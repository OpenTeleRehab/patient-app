import { createVideoPlayer, type VideoPlayer, type VideoThumbnail } from 'expo-video';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const MAX_CACHED = 40;
const READY_TIMEOUT = 20_000;
const THUMBNAIL_WIDTH = 400;

// In memory only: a thumbnail is a reference to a native image. Under each of a video's keys, so the server's copy
// of a video sent from here (same upload id) shows the frame already made from the local file.
const cache = new Map<string, VideoThumbnail>();

// One video at a time: each needs a player of its own, and a chat can show many
let queue: Promise<unknown> = Promise.resolve();

// iOS takes the frame from the player's loaded asset; Android reads the source itself
function whenReady(player: VideoPlayer) {
  if (Platform.OS !== 'ios' || player.status === 'readyToPlay') {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('Video not ready in time')), READY_TIMEOUT);
    const subscription = player.addListener('statusChange', ({ status, error }) => {
      if (status === 'readyToPlay') {
        finish();
      } else if (status === 'error') {
        finish(new Error(error?.message ?? 'Video failed to load'));
      }
    });

    function finish(error?: Error) {
      clearTimeout(timer);
      subscription.remove();
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    }
  });
}

async function makeThumbnail(uri: string, headers: Record<string, string> | undefined) {
  const player = createVideoPlayer({ uri, headers });

  try {
    await whenReady(player);

    const [thumbnail] = await player.generateThumbnailsAsync(0, { maxWidth: THUMBNAIL_WIDTH });

    return thumbnail;
  } finally {
    player.release();
  }
}

function remember(keys: string[], thumbnail: VideoThumbnail) {
  keys.forEach((key) => {
    cache.delete(key);
    cache.set(key, thumbnail);
  });

  while (cache.size > MAX_CACHED) {
    cache.delete(cache.keys().next().value!);
  }
}

const cached = (keys: string[]) => keys.map((key) => cache.get(key)).find(Boolean);

// A frame of the video for its bubble; undefined until it's made, and when it can't be (offline, a format the
// device can't read), where the bubble keeps its play icon
export function useVideoThumbnail(
  uri: string | undefined,
  headers: Record<string, string> | undefined,
  keys: string[],
) {
  const keyList = keys.join('\n');
  // The login headers are a new object on every render
  const headersKey = JSON.stringify(headers ?? null);
  const [made, setMade] = useState<{ keyList: string; thumbnail: VideoThumbnail }>();

  useEffect(() => {
    const ownKeys = keyList ? keyList.split('\n') : [];

    if (!uri || !ownKeys.length || cached(ownKeys)) {
      return;
    }

    let isCurrent = true;
    const task = queue.then(async () => {
      // Made meanwhile by another bubble of the same video, or no longer on screen
      if (!isCurrent || cached(ownKeys)) {
        return;
      }

      const thumbnail = await makeThumbnail(uri, JSON.parse(headersKey) ?? undefined);

      if (thumbnail) {
        remember(ownKeys, thumbnail);
        if (isCurrent) {
          setMade({ keyList, thumbnail });
        }
      }
    });

    // A failure leaves the play icon, and mustn't stop the videos queued after it
    queue = task.catch(() => {});

    return () => {
      isCurrent = false;
    };
  }, [headersKey, keyList, uri]);

  return cached(keys) ?? (made?.keyList === keyList ? made.thumbnail : undefined);
}
