import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { buildApiUrl } from "../../constants/api";
import { getThemeColors, ThemeColors } from "../../constants/theme";
import { useTheme } from "../../contexts/ThemeContext";

type CropRecord = {
  id: string;
  crop_name: string;
  variety?: string | null;
  planting_date?: string | null;
  expected_harvest?: string | null;
  location?: string | null;
  notes?: string | null;
  status?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

type CropStats = {
  total: number;
  active: number;
  harvested: number;
  dueSoon: number;
};

const formatDate = (value?: string | null) => {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const daysUntil = (value?: string | null) => {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const diff = parsed.getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
};

const calculateProgress = (planting?: string | null, harvest?: string | null) => {
  if (!planting || !harvest) return 40;
  const plantingDate = new Date(planting).getTime();
  const harvestDate = new Date(harvest).getTime();
  if (Number.isNaN(plantingDate) || Number.isNaN(harvestDate) || harvestDate <= plantingDate) {
    return 40;
  }
  const totalDuration = harvestDate - plantingDate;
  const elapsed = Date.now() - plantingDate;
  const ratio = Math.min(Math.max(elapsed / totalDuration, 0), 1);
  return Math.round(ratio * 100);
};

const deriveStats = (records: CropRecord[]): CropStats => {
  const total = records.length;
  const harvested = records.filter(
    (crop) => (crop.status ?? "").toLowerCase() === "harvested"
  ).length;
  const active = records.filter((crop) => {
    const status = (crop.status ?? "").toLowerCase();
    return status !== "harvested" && status !== "failed";
  }).length;
  const dueSoon = records.filter((crop) => {
    const days = daysUntil(crop.expected_harvest);
    return typeof days === "number" && days >= 0 && days <= 14;
  }).length;

  return { total, harvested, active, dueSoon };
};

const describeNextAction = (status?: string | null, expected?: string | null) => {
  const normalized = (status ?? "").toLowerCase();
  switch (normalized) {
    case "planted":
      return "Keep soil moist and monitor germination.";
    case "growing":
      return "Plan fertilizer schedule and scout for pests.";
    case "harvested":
      return "Record yields and update storage.";
    case "failed":
      return "Review notes to improve next season.";
    default:
      if (expected) {
        const days = daysUntil(expected);
        if (typeof days === "number") {
          if (days < 0) return "Harvest window has passed.";
          if (days === 0) return "Harvest today.";
          if (days <= 7) return `Harvest in ${days} day${days > 1 ? "s" : ""}.`;
        }
      }
      return "Add notes or set a status to unlock tips.";
  }
};

const statusMeta = (status: string | null | undefined, colors: ThemeColors) => {
  const normalized = (status ?? "").toLowerCase();
  switch (normalized) {
    case "planted":
      return { label: "Planted", color: colors.info, background: `${colors.info}1A` };
    case "growing":
      return { label: "Growing", color: colors.primary, background: `${colors.primary}1A` };
    case "harvested":
      return { label: "Harvested", color: colors.success, background: `${colors.success}1A` };
    case "failed":
      return { label: "Failed", color: colors.error, background: `${colors.error}1A` };
    default:
      return { label: "Unknown", color: colors.textSecondary, background: `${colors.border}` };
  }
};

export default function CropsScreen() {
  const router = useRouter();
  const { currentTheme } = useTheme();
  const colors = getThemeColors(currentTheme);
  const { bottom: bottomInset } = useSafeAreaInsets();
  const styles = createStyles(colors, bottomInset);

  const [crops, setCrops] = useState<CropRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sessionToken, setSessionToken] = useState<string | null>(null);

  const stats = useMemo(() => deriveStats(crops), [crops]);

  const filteredCrops = useMemo(() => {
    if (!searchQuery.trim()) return crops;
    const term = searchQuery.toLowerCase();
    return crops.filter((crop) =>
      [crop.crop_name, crop.variety, crop.location, crop.status]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(term))
    );
  }, [crops, searchQuery]);

  const fetchCrops = useCallback(
    async (token: string, silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const response = await fetch(buildApiUrl("/api/crops?order=DESC"), {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        const payload = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(payload?.message || "Failed to load crops.");
        }

        setCrops(Array.isArray(payload?.data) ? payload.data : []);
      } catch (err) {
        console.error("Failed to fetch crops:", err);
        setError(err instanceof Error ? err.message : "Unable to load crops.");
        setCrops([]);
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const loadSession = async () => {
      try {
        const stored = await AsyncStorage.getItem("userLoggedIn");
        if (!stored) {
          setSessionToken(null);
          setLoading(false);
          return;
        }

        const parsed = JSON.parse(stored);
        const token = parsed?.token as string | undefined;
        if (!token) {
          setSessionToken(null);
          setLoading(false);
          return;
        }

        setSessionToken(token);
        await fetchCrops(token);
      } catch (err) {
        console.error("Failed to load session:", err);
        setError("Could not load your session. Please sign in again.");
        setLoading(false);
      }
    };

    loadSession();
  }, [fetchCrops]);

  const handleRefresh = useCallback(async () => {
    if (!sessionToken) {
      setError("Please sign in again to refresh your crops.");
      return;
    }
    setRefreshing(true);
    await fetchCrops(sessionToken, true);
    setRefreshing(false);
  }, [sessionToken, fetchCrops]);

  const goToNewCrop = () => {
    router.push("/crops/newCrop");
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <MaterialCommunityIcons name="sprout" size={24} color={colors.primary} />
          <Text style={styles.screenTitle}>My Crops</Text>
        </View>
        <TouchableOpacity style={styles.headerButton} onPress={handleRefresh}>
          <Ionicons name="refresh" size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats.total}</Text>
            <Text style={styles.statLabel}>Total Crops</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats.active}</Text>
            <Text style={styles.statLabel}>Active</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats.dueSoon}</Text>
            <Text style={styles.statLabel}>Harvest Soon</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats.harvested}</Text>
            <Text style={styles.statLabel}>Harvested</Text>
          </View>
        </View>

        <View style={styles.searchContainer}>
          <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search by crop name, status, or location"
            placeholderTextColor={colors.textSecondary}
            style={styles.searchInput}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        {loading && !refreshing ? (
          <View style={styles.loader}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loaderText}>Loading your crops...</Text>
          </View>
        ) : filteredCrops.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons name="sprout-outline" size={56} color={colors.border} />
            <Text style={styles.emptyTitle}>No crops found</Text>
            <Text style={styles.emptySubtitle}>
              {searchQuery
                ? "No crops match your search. Try a different keyword."
                : "You have not added any crops yet."}
            </Text>
            <TouchableOpacity style={styles.emptyButton} onPress={goToNewCrop}>
              <Ionicons name="add" size={18} color={colors.background} />
              <Text style={styles.emptyButtonText}>Add a crop</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.listSection}>
            {filteredCrops.map((crop) => {
              const status = statusMeta(crop.status, colors);
              const progress = calculateProgress(crop.planting_date, crop.expected_harvest);
              const days = daysUntil(crop.expected_harvest);
              return (
                <View key={crop.id} style={styles.cropCard}>
                  <View style={styles.cropHeader}>
                    <View style={styles.cropIcon}>
                      <MaterialCommunityIcons name="sprout" size={24} color={colors.primary} />
                    </View>
                    <View style={styles.cropInfo}>
                      <Text style={styles.cropName}>{crop.crop_name}</Text>
                      <Text style={styles.cropVariety}>
                        {crop.variety ? crop.variety : "Variety not set"}
                      </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: status.background }]}>
                      <Text style={[styles.statusText, { color: status.color }]}>
                        {status.label}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metaRow}>
                    <View style={styles.metaItem}>
                      <Ionicons name="calendar-outline" size={16} color={colors.textSecondary} />
                      <View style={styles.metaTextGroup}>
                        <Text style={styles.metaLabel}>Planted</Text>
                        <Text style={styles.metaValue}>{formatDate(crop.planting_date)}</Text>
                      </View>
                    </View>
                    <View style={styles.metaItem}>
                      <Ionicons name="calendar" size={16} color={colors.textSecondary} />
                      <View style={styles.metaTextGroup}>
                        <Text style={styles.metaLabel}>Expected harvest</Text>
                        <Text style={styles.metaValue}>{formatDate(crop.expected_harvest)}</Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.metaRow}>
                    <View style={styles.metaItem}>
                      <Ionicons name="location-outline" size={16} color={colors.textSecondary} />
                      <View style={styles.metaTextGroup}>
                        <Text style={styles.metaLabel}>Location</Text>
                        <Text style={styles.metaValue}>
                          {crop.location ? crop.location : "—"}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.metaItem}>
                      <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
                      <View style={styles.metaTextGroup}>
                        <Text style={styles.metaLabel}>Countdown</Text>
                        <Text style={styles.metaValue}>
                          {typeof days === "number"
                            ? days < 0
                              ? "Past due"
                              : `${days} day${days === 1 ? "" : "s"}`
                            : "—"}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.progressSection}>
                    <View style={styles.progressHeader}>
                      <Text style={styles.progressLabel}>Growth progress</Text>
                      <Text style={styles.progressValue}>{progress}%</Text>
                    </View>
                    <View style={styles.progressBar}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${progress}%`, backgroundColor: status.color },
                        ]}
                      />
                    </View>
                  </View>

                  {crop.notes ? (
                    <View style={styles.notesBox}>
                      <Text style={styles.notesLabel}>Notes</Text>
                      <Text style={styles.notesText}>{crop.notes}</Text>
                    </View>
                  ) : null}

                  <View style={styles.actionRow}>
                    <View style={styles.actionTextGroup}>
                      <Text style={styles.actionLabel}>Next step</Text>
                      <Text style={styles.actionText}>
                        {describeNextAction(crop.status, crop.expected_harvest)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.actionButton}
                      onPress={() => router.push(`/crops/${crop.id}`)}
                    >
                      <Text style={styles.actionButtonText}>View</Text>
                      <Ionicons name="chevron-forward" size={16} color={colors.primary} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <TouchableOpacity style={styles.fab} onPress={goToNewCrop}>
        <Ionicons name="leaf" size={26} color={colors.background} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors, bottomInset: number) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    headerButton: {
      padding: 8,
      borderRadius: 10,
      backgroundColor: `${colors.primary}15`,
    },
    screenTitle: {
      color: colors.text,
      fontSize: 20,
      fontWeight: "700",
    },
    scrollContent: {
      padding: 20,
      paddingBottom: 120,
      gap: 16,
    },
    errorBanner: {
      borderRadius: 12,
      borderWidth: 1,
      borderColor: `${colors.error}30`,
      backgroundColor: `${colors.error}10`,
      padding: 12,
    },
    errorText: {
      color: colors.error,
      fontWeight: "600",
    },
    statsRow: {
      flexDirection: "row",
      gap: 10,
    },
    statCard: {
      flex: 1,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      padding: 14,
      alignItems: "center",
    },
    statValue: {
      fontSize: 20,
      fontWeight: "700",
      color: colors.text,
    },
    statLabel: {
      marginTop: 4,
      fontSize: 12,
      color: colors.textSecondary,
    },
    searchContainer: {
      flexDirection: "row",
      alignItems: "center",
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      paddingHorizontal: 14,
      paddingVertical: 10,
      gap: 10,
    },
    searchInput: {
      flex: 1,
      color: colors.text,
      fontSize: 15,
    },
    loader: {
      alignItems: "center",
      paddingVertical: 60,
      gap: 14,
    },
    loaderText: {
      color: colors.textSecondary,
    },
    emptyState: {
      alignItems: "center",
      paddingVertical: 80,
      gap: 12,
    },
    emptyTitle: {
      fontSize: 20,
      fontWeight: "700",
      color: colors.text,
    },
    emptySubtitle: {
      textAlign: "center",
      color: colors.textSecondary,
      paddingHorizontal: 20,
    },
    emptyButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginTop: 8,
      backgroundColor: colors.primary,
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderRadius: 10,
    },
    emptyButtonText: {
      color: colors.background,
      fontWeight: "600",
    },
    listSection: {
      gap: 16,
    },
    cropCard: {
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      padding: 16,
      gap: 16,
    },
    cropHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    cropIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: `${colors.primary}15`,
      alignItems: "center",
      justifyContent: "center",
    },
    cropInfo: {
      flex: 1,
    },
    cropName: {
      fontSize: 18,
      fontWeight: "700",
      color: colors.text,
    },
    cropVariety: {
      color: colors.textSecondary,
      marginTop: 4,
      fontSize: 13,
    },
    statusBadge: {
      borderRadius: 12,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    statusText: {
      fontWeight: "600",
      fontSize: 12,
    },
    metaRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 12,
    },
    metaItem: {
      flex: 1,
      flexDirection: "row",
      gap: 10,
      alignItems: "flex-start",
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    metaTextGroup: {
      flex: 1,
    },
    metaLabel: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    metaValue: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
      marginTop: 2,
    },
    progressSection: {
      gap: 8,
    },
    progressHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    progressLabel: {
      color: colors.textSecondary,
      fontSize: 13,
    },
    progressValue: {
      fontWeight: "700",
      color: colors.text,
    },
    progressBar: {
      height: 6,
      backgroundColor: colors.border,
      borderRadius: 4,
      overflow: "hidden",
    },
    progressFill: {
      height: "100%",
      borderRadius: 4,
    },
    notesBox: {
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      padding: 12,
      gap: 4,
    },
    notesLabel: {
      fontSize: 12,
      textTransform: "uppercase",
      color: colors.textSecondary,
      letterSpacing: 0.5,
    },
    notesText: {
      color: colors.text,
      fontSize: 14,
      lineHeight: 20,
    },
    actionRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 16,
    },
    actionTextGroup: {
      flex: 1,
    },
    actionLabel: {
      color: colors.textSecondary,
      fontSize: 12,
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    actionText: {
      color: colors.text,
      fontSize: 14,
      marginTop: 4,
      lineHeight: 20,
    },
    actionButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    actionButtonText: {
      color: colors.primary,
      fontWeight: "700",
      fontSize: 14,
    },
    fab: {
      position: "absolute",
      bottom: 24 + bottomInset,
      right: 20,
      backgroundColor: colors.primary,
      width: 60,
      height: 60,
      borderRadius: 30,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: colors.primary,
      shadowOpacity: 0.3,
      shadowRadius: 10,
      elevation: 6,
    },
  });