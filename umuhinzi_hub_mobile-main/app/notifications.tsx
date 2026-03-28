import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
} from "react-native";
import { GestureHandlerRootView, Swipeable } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";

import { buildApiUrl } from "../constants/api";
import { getThemeColors, ThemeColors } from "../constants/theme";
import { useTheme } from "../contexts/ThemeContext";

// Interface matching your frontend needs
interface Notification {
  id: string;
  title: string;
  message: string;
  time: string;
  type: "info" | "success" | "warning" | "alert";
  read: boolean;
  rawDate: string;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { currentTheme } = useTheme();
  const colors = getThemeColors(currentTheme);
  const styles = createStyles(colors);

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread" | "alerts">("all");

  // --- STATE FOR DOUBLE TAP & MODAL ---
  const [selectedNotification, setSelectedNotification] = useState<Notification | null>(null);
  const [lastTap, setLastTap] = useState<number | null>(null);
  const [lastTapId, setLastTapId] = useState<string | null>(null);

  // --- 1. HELPER: Format Time ---
  const formatTime = (dateString: string) => {
    if (!dateString) return "";
    const now = new Date();
    const date = new Date(dateString);
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) return "Just now";
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 172800) return "Yesterday";
    return date.toLocaleDateString();
  };

  // --- 2. FETCH NOTIFICATIONS ---
  const fetchNotifications = useCallback(async () => {
    try {
      const storedSession = await AsyncStorage.getItem("userLoggedIn");
      if (!storedSession) {
        setLoading(false);
        return;
      }

      const { token } = JSON.parse(storedSession);

      const response = await fetch(buildApiUrl("/api/notifications"), {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        console.warn("Notification fetch status:", response.status);
        setLoading(false);
        return;
      }

      const json = await response.json();

      let rawData: any[] = [];
      if (Array.isArray(json)) {
        rawData = json;
      } else if (json.data && Array.isArray(json.data)) {
        rawData = json.data;
      } else {
        rawData = [];
      }

      const mappedData: Notification[] = rawData.map((item: any) => ({
        id: item.id,
        title: item.title || "Notification",
        message: item.message || "",
        type: item.type || "info",
        read: item.is_read ?? false,
        time: formatTime(item.created_at),
        rawDate: item.created_at,
      }));

      mappedData.sort((a, b) => new Date(b.rawDate).getTime() - new Date(a.rawDate).getTime());

      setNotifications(mappedData);
    } catch (error) {
      console.error("Fetch error:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchNotifications();
  };

  // --- 3. ACTIONS ---
  const markAsRead = async (id: string) => {
    // Optimistic UI update
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );

    try {
      const storedSession = await AsyncStorage.getItem("userLoggedIn");
      if (!storedSession) return;
      const { token } = JSON.parse(storedSession);

      await fetch(buildApiUrl(`/api/notifications/${id}/read`), {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch (error) {
      console.error("Mark read error:", error);
    }
  };

  const markAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));

    try {
      const storedSession = await AsyncStorage.getItem("userLoggedIn");
      if (!storedSession) return;
      const { token } = JSON.parse(storedSession);

      await fetch(buildApiUrl(`/api/notifications/read-all`), {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch (error) {
      console.error("Mark all read error:", error);
    }
  };

  const deleteNotification = async (id: string) => {
    Alert.alert("Delete", "Are you sure you want to remove this notification?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const previousList = [...notifications];
          setNotifications((prev) => prev.filter((n) => n.id !== id));

          try {
            const storedSession = await AsyncStorage.getItem("userLoggedIn");
            if (!storedSession) return;
            const { token } = JSON.parse(storedSession);

            const response = await fetch(buildApiUrl(`/api/notifications/${id}`), {
              method: "DELETE",
              headers: { Authorization: `Bearer ${token}` },
            });

            if (!response.ok) throw new Error("Delete failed");
          } catch (error) {
            console.error("Delete error:", error);
            setNotifications(previousList);
            Alert.alert("Error", "Could not delete notification");
          }
        },
      },
    ]);
  };

  // --- 4. DOUBLE TAP HANDLER ---
  const handleCardPress = (item: Notification) => {
    const now = Date.now();
    const DOUBLE_PRESS_DELAY = 300; // milliseconds

    if (lastTap && (now - lastTap) < DOUBLE_PRESS_DELAY && lastTapId === item.id) {
      // Double Tap Detected -> Show Modal
      setSelectedNotification(item);
      // Also mark as read on double tap if desired
      if (!item.read) markAsRead(item.id);
    } else {
      // Single Tap -> Mark Read
      markAsRead(item.id);
    }

    setLastTap(now);
    setLastTapId(item.id);
  };

  // --- 5. FILTER LOGIC ---
  const filteredNotifications = notifications.filter((n) => {
    if (filter === "unread") return !n.read;
    if (filter === "alerts") return n.type === "alert" || n.type === "warning";
    return true;
  });

  // --- 6. RENDER HELPERS ---
  const getIcon = (type: string) => {
    switch (type) {
      case "success": return <Ionicons name="checkmark-circle" size={24} color={colors.success} />;
      case "warning": return <Ionicons name="warning" size={24} color={colors.warning} />;
      case "alert": return <Ionicons name="alert-circle" size={24} color={colors.error} />;
      default: return <Ionicons name="information-circle" size={24} color={colors.info} />;
    }
  };

  const renderRightActions = (id: string) => (
    <TouchableOpacity
      style={styles.deleteAction}
      onPress={() => deleteNotification(id)}
    >
      <Ionicons name="trash-outline" size={24} color="#fff" />
    </TouchableOpacity>
  );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color={colors.primary} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Notifications</Text>
            <TouchableOpacity onPress={markAllAsRead}>
              <MaterialCommunityIcons name="check-all" size={24} color={colors.primary} />
            </TouchableOpacity>
          </View>

          {/* Filters */}
          <View style={styles.filterContainer}>
            {["all", "unread", "alerts"].map((f) => (
              <TouchableOpacity
                key={f}
                style={[
                  styles.filterBadge,
                  filter === f && { backgroundColor: colors.primary },
                ]}
                onPress={() => setFilter(f as any)}
              >
                <Text
                  style={[
                    styles.filterText,
                    filter === f ? { color: colors.background } : { color: colors.textSecondary },
                  ]}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Content */}
        {loading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <FlatList
            data={filteredNotifications}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
            }
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Ionicons name="notifications-off-outline" size={48} color={colors.textSecondary} />
                <Text style={styles.emptyText}>No notifications found</Text>
              </View>
            }
            renderItem={({ item }) => (
              <Swipeable renderRightActions={() => renderRightActions(item.id)}>
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={() => handleCardPress(item)}
                  style={[
                    styles.notificationCard,
                    !item.read && { backgroundColor: `${colors.primary}08` },
                  ]}
                >
                  <View style={styles.iconContainer}>{getIcon(item.type)}</View>
                  <View style={styles.contentContainer}>
                    <View style={styles.cardHeader}>
                      <Text style={[styles.title, !item.read && styles.unreadTitle]}>
                        {item.title}
                      </Text>
                      <Text style={styles.time}>{item.time}</Text>
                    </View>
                    <Text style={styles.message} numberOfLines={2}>
                      {item.message}
                    </Text>
                    {/* Small Hint */}
                    <Text style={[styles.tapHint, { color: colors.gray400 }]}>
                      Double tap to view full
                    </Text>
                  </View>
                  {!item.read && <View style={styles.unreadDot} />}
                </TouchableOpacity>
              </Swipeable>
            )}
          />
        )}

        {/* --- DETAIL MODAL --- */}
        <Modal
          visible={!!selectedNotification}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setSelectedNotification(null)}
        >
          <Pressable 
            style={styles.modalOverlay} 
            onPress={() => setSelectedNotification(null)}
          >
            {selectedNotification && (
              <Pressable style={styles.modalContent} onPress={() => {}}>
                <View style={styles.modalHeader}>
                  <View style={[styles.modalIconCircle, { backgroundColor: `${colors.primary}15` }]}>
                    {getIcon(selectedNotification.type)}
                  </View>
                  <TouchableOpacity 
                    onPress={() => setSelectedNotification(null)}
                    style={styles.closeButton}
                  >
                    <Ionicons name="close" size={24} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false}>
                  <Text style={styles.modalTitle}>{selectedNotification.title}</Text>
                  <Text style={styles.modalTime}>{selectedNotification.time}</Text>
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  
                  <Text style={styles.modalMessage}>
                    {selectedNotification.message}
                  </Text>
                </ScrollView>

                <TouchableOpacity 
                  style={[styles.modalActionBtn, { backgroundColor: colors.primary }]}
                  onPress={() => setSelectedNotification(null)}
                >
                  <Text style={[styles.modalActionText, { color: colors.background }]}>Close</Text>
                </TouchableOpacity>
              </Pressable>
            )}
          </Pressable>
        </Modal>

      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 15,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.card,
    },
    headerTop: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 15,
    },
    backButton: {
      padding: 4,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: "bold",
      color: colors.text,
    },
    filterContainer: {
      flexDirection: "row",
      gap: 10,
    },
    filterBadge: {
      paddingVertical: 6,
      paddingHorizontal: 16,
      borderRadius: 20,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterText: {
      fontSize: 13,
      fontWeight: "600",
    },
    listContent: {
      paddingBottom: 20,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
    },
    notificationCard: {
      flexDirection: "row",
      padding: 16,
      backgroundColor: colors.card,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      alignItems: "flex-start",
    },
    iconContainer: {
      marginRight: 12,
      marginTop: 2,
    },
    contentContainer: {
      flex: 1,
    },
    cardHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 4,
    },
    title: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.text,
      flex: 1,
      marginRight: 8,
    },
    unreadTitle: {
      fontWeight: "bold",
      color: colors.text,
    },
    time: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    message: {
      fontSize: 13,
      color: colors.textSecondary,
      lineHeight: 18,
    },
    tapHint: {
      fontSize: 10,
      marginTop: 6,
      fontStyle: 'italic',
    },
    unreadDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.primary,
      marginLeft: 8,
      marginTop: 6,
    },
    deleteAction: {
      backgroundColor: colors.error,
      justifyContent: "center",
      alignItems: "center",
      width: 75,
      height: "100%",
    },
    emptyState: {
      alignItems: "center",
      justifyContent: "center",
      paddingTop: 100,
      opacity: 0.5,
    },
    emptyText: {
      marginTop: 10,
      fontSize: 16,
      color: colors.textSecondary,
    },
    // Modal Styles
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
    },
    modalContent: {
      width: '100%',
      maxHeight: '80%',
      backgroundColor: colors.card,
      borderRadius: 20,
      padding: 24,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 10,
      elevation: 10,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 16,
    },
    modalIconCircle: {
      width: 48,
      height: 48,
      borderRadius: 24,
      justifyContent: 'center',
      alignItems: 'center',
    },
    closeButton: {
      padding: 4,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: colors.text,
      marginBottom: 6,
    },
    modalTime: {
      fontSize: 13,
      color: colors.textSecondary,
      marginBottom: 12,
    },
    divider: {
      height: 1,
      width: '100%',
      marginBottom: 16,
    },
    modalMessage: {
      fontSize: 15,
      color: colors.text,
      lineHeight: 24,
      marginBottom: 20,
    },
    modalActionBtn: {
      paddingVertical: 12,
      borderRadius: 12,
      alignItems: 'center',
      marginTop: 10,
    },
    modalActionText: {
      fontWeight: 'bold',
      fontSize: 16,
    },
  });