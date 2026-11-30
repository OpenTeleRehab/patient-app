import { Text } from '@rneui/themed';
import { FlatList, StyleSheet, View } from 'react-native';

import { getTwilio } from '@/call/native';
import { displayName, hasVideo, type Remote } from '@/components/call/use-twilio-room';
import { ContactAvatar } from '@/components/chat/contact-avatar';
import { makeStyles } from '@/theme/make-styles';

export function ParticipantTiles({ tiles }: { tiles: Remote[] }) {
  const styles = useStyles();
  const Twilio = getTwilio();

  if (!Twilio) {
    return null;
  }

  return (
    <FlatList
      horizontal
      contentContainerStyle={styles.tiles}
      data={tiles}
      keyExtractor={(remote) => remote.sid}
      // Twilio's views are native surfaces: clipping them off screen breaks their video
      removeClippedSubviews={false}
      renderItem={({ item }) => (
        <View accessible accessibilityLabel={displayName(item.identity)} style={styles.tile}>
          {hasVideo(item) ? (
            // Above the full-screen video, which is a native surface too
            <Twilio.TwilioVideoParticipantView
              key={item.videoTrackSid}
              applyZOrder
              style={StyleSheet.absoluteFill}
              trackIdentifier={{ participantSid: item.sid, videoTrackSid: item.videoTrackSid! }}
            />
          ) : (
            <ContactAvatar name={displayName(item.identity)} size={44} />
          )}
          <Text numberOfLines={1} style={styles.tileName}>
            {displayName(item.identity)}
          </Text>
        </View>
      )}
      showsHorizontalScrollIndicator={false}
      style={styles.tileList}
    />
  );
}

const useStyles = makeStyles((theme) => ({
  tileList: {
    alignSelf: 'stretch',
    flexGrow: 0,
  },
  tiles: {
    gap: 8,
  },
  tile: {
    alignItems: 'center',
    backgroundColor: theme.colors.black,
    borderColor: theme.colors.primary,
    borderWidth: 2,
    height: 96,
    justifyContent: 'center',
    overflow: 'hidden',
    width: 96,
  },
  tileName: {
    bottom: 6,
    color: theme.colors.white,
    fontSize: 12,
    left: 4,
    position: 'absolute',
    right: 4,
    textAlign: 'center',
  },
}));
