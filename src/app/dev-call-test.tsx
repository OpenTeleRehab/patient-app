// TEMPORARY debugging harness: a real call screen in a real Twilio room (alone, our camera on). Delete after use.
import { useState } from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';

import { callRinging } from '@/store/call-slice';
import { connectCall, finishCall } from '@/store/call-thunks/actions';
import { useAppDispatch } from '@/store/hooks';

export default function DevCallTest() {
  const dispatch = useAppDispatch();
  const [log, setLog] = useState('');

  const start = (endAfter: number) => {
    const roomId = `devcall-${Date.now()}`;

    dispatch(
      callRinging({
        direction: 'outgoing',
        phase: 'connecting',
        messageId: roomId,
        rid: roomId,
        roomId,
        peerName: 'Dev test',
        isVideo: true,
      }),
    );

    dispatch(connectCall());
    setLog(`started ${roomId}, ends in ${endAfter} ms`);
    console.log('[devcall] start', roomId);
    setTimeout(() => {
      console.log('[devcall] finish', Date.now());
      dispatch(finishCall());
    }, endAfter);
  };

  return (
    <View style={styles.page}>
      <Text style={styles.title}>Dev call test</Text>
      <Text>{log}</Text>
      <Button title="Start (ends after 12 s)" onPress={() => start(12000)} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: '#fff', flex: 1, gap: 16, padding: 40, paddingTop: 120 },
  title: { fontSize: 24 },
});
