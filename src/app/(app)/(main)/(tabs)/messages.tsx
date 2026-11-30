import { useNetInfo } from '@react-native-community/netinfo';
import { skipToken } from '@reduxjs/toolkit/query/react';
import { Icon, Text, useTheme } from '@rneui/themed';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';

import { ChatRoomItem } from '@/components/chat/chat-room-item';
import { ServerDownBanner } from '@/components/chat/server-down-banner';
import { EmptyState } from '@/components/empty-state';
import { SearchInput } from '@/components/search-input';
import { FontWeight, Spacing } from '@/constants/theme';
import { routes } from '@/navigation/routes';
import { useCanSync } from '@/session/use-session';
import { useGetProfessionsQuery } from '@/store/api/profession-api';
import { selectChatAuth, selectIsChatServerDown, selectIsLoadingChatRooms } from '@/store/chat-connection-slice';
import { selectChatRooms } from '@/store/chat-slice';
import { loadChatRooms } from '@/store/chat-thunks';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectProfessions } from '@/store/profession-slice';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import { CHAT_CONTACT_GROUPS, type ChatContactGroup } from '@/types/chat';
import { byLastMessage } from '@/utils/chat-rooms';
import { matchesSearch } from '@/utils/search';

export default function MessagesScreen() {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { isConnected, isInternetReachable } = useNetInfo();
  const isOnline = !!isConnected && isInternetReachable !== false;
  const canSync = useCanSync();
  const profile = useAppSelector(selectProfile);
  const savedRooms = useAppSelector(selectChatRooms);
  // Within each group, as the sections keep this order
  const rooms = byLastMessage(savedRooms);
  const auth = useAppSelector(selectChatAuth);
  const isLoading = useAppSelector(selectIsLoadingChatRooms);
  const isServerDown = useAppSelector(selectIsChatServerDown) && isOnline;
  const professions = useAppSelector(selectProfessions);
  const [collapsed, setCollapsed] = useState<ChatContactGroup[]>([]);
  const [query, setQuery] = useState('');
  const isSearching = query.trim().length > 0;

  useGetProfessionsQuery(canSync && profile ? profile.country_id : skipToken);

  // Online, but the chat login (this profile's) hasn't finished yet: rooms are about to load
  const isWaitingForChat = isOnline && auth?.userId !== profile?.chat_user_id;

  const professionName = (id?: number | null) => professions.find((profession) => profession.id === id)?.name;
  // By name, username (identity) or profession
  const shownRooms = isSearching
    ? rooms.filter((room) => matchesSearch(query, room.name, room.contact.username, professionName(room.professionId)))
    : rooms;

  // While searching, every group is open, so a match isn't hidden in a collapsed one
  const sections = CHAT_CONTACT_GROUPS.map((group) => ({
    group,
    data: !isSearching && collapsed.includes(group) ? [] : shownRooms.filter((room) => room.group === group),
    count: shownRooms.filter((room) => room.group === group).length,
  })).filter((section) => section.count > 0);

  const toggle = (group: ChatContactGroup) =>
    setCollapsed((current) =>
      current.includes(group) ? current.filter((item) => item !== group) : [...current, group],
    );

  // The saved chats stay readable while the chat server is down, under a notice
  return (
    <View style={styles.container}>
      {rooms.length > 0 ? (
        <View style={styles.searchBar}>
          <SearchInput value={query} onChangeText={setQuery} />
        </View>
      ) : null}
      <SectionList
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(room) => room.rid}
        ListEmptyComponent={
          isSearching ? (
            <EmptyState icon="search" title={t('common.no_results')} />
          ) : (isLoading || isWaitingForChat) && !isServerDown ? (
            <ActivityIndicator
              accessibilityLabel={t('common.loading')}
              color={theme.colors.primary}
              size="large"
              style={styles.loading}
            />
          ) : (
            <EmptyState icon="chat-bubble-outline" title={t('chat_message.no_conversation')} />
          )
        }
        ListHeaderComponent={isServerDown ? <ServerDownBanner /> : undefined}
        refreshControl={
          <RefreshControl
            enabled={!!auth && canSync}
            refreshing={rooms.length > 0 && isLoading}
            onRefresh={() => {
              dispatch(loadChatRooms());
            }}
          />
        }
        renderItem={({ item }) => (
          <ChatRoomItem
            // Presence isn't updated while the chat server is down either
            isPresenceKnown={!isServerDown && isOnline}
            professionName={professionName(item.professionId)}
            room={item}
            onPress={() => router.push(routes.chatRoom(item.rid))}
          />
        )}
        renderSectionHeader={({ section }) => {
          const isExpanded = isSearching || !collapsed.includes(section.group);

          return (
            <Pressable
              accessibilityLabel={`${t(`common.${section.group}`)}, ${section.count}`}
              accessibilityRole="button"
              accessibilityState={{ expanded: isExpanded, disabled: isSearching }}
              disabled={isSearching}
              style={styles.groupHeader}
              onPress={() => toggle(section.group)}
            >
              <Text accessibilityRole="header" style={styles.groupTitle}>
                {t(`common.${section.group}`)}
              </Text>
              <Icon
                color={theme.colors.primary}
                name={isExpanded ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
                type="material"
              />
            </Pressable>
          );
        }}
        sections={sections}
        stickySectionHeadersEnabled={false}
        style={styles.container}
      />
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.fieldBackground,
    flex: 1,
  },
  searchBar: {
    backgroundColor: theme.colors.white,
    borderBottomColor: theme.colors.inputBackground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    padding: Spacing.two,
  },
  content: {
    flexGrow: 1,
    paddingBottom: Spacing.three,
  },
  groupHeader: {
    alignItems: 'center',
    backgroundColor: theme.colors.white,
    borderBottomColor: theme.colors.inputBackground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.one,
    minHeight: 48,
    paddingHorizontal: Spacing.three,
  },
  groupTitle: {
    color: theme.colors.primary,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  loading: {
    marginTop: Spacing.five,
  },
}));
