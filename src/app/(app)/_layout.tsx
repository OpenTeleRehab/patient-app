import { Drawer } from 'expo-router/drawer';

import { DrawerContent } from '@/components/navigation/drawer-content';

export default function AppLayout() {
  return (
    <Drawer
      drawerContent={(props) => <DrawerContent {...props} />}
      screenOptions={{
        drawerPosition: 'right',
        headerShown: false,
        swipeEnabled: false,
      }}
    >
      <Drawer.Screen name="(main)" />
    </Drawer>
  );
}
