import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { buildApiUrl } from "../../constants/api";
import { getThemeColors, ThemeColors } from "../../constants/theme";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../contexts/ThemeContext";

const FALLBACK_AVATAR = "https://images.unsplash.com/photo-1577221084711-3f49713cbe14?w=150&h=150&fit=crop&crop=face";

type StoredSession = {
  user?: {
    id?: string;
    name?: string;
    email?: string;
    created_at?: string;
    avatar_url?: string;
    region?: string;
    village?: string;
  };
  token?: string;
  loginTime?: string;
};

type ProfileData = {
  id?: string;
  user_id?: string;
  full_name?: string;
  region?: string;
  village?: string;
  farm_size?: number;
  digital_literacy_level?: string;
  avatar_url?: string;
  created_at?: string;
  updated_at?: string;
};

export default function ProfileScreen() {
  // --- HOOKS ---
  const router = useRouter();
  const { signOut } = useAuth();
  const { currentTheme } = useTheme();
  const colors = getThemeColors(currentTheme);
  const styles = createStyles(colors);

  // --- STATE ---
  const [isEditing, setIsEditing] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [profileData, setProfileData] = useState<ProfileData | null>(null);
  const [storedSession, setStoredSession] = useState<StoredSession | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  React.useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  // --- LOGOUT HANDLER ---
  const handleLogoutConfirm = useCallback(async () => {
    setShowLogoutModal(false);
    try {
      await AsyncStorage.removeItem("userLoggedIn");
    } catch (error) {
      console.warn("Failed to clear session:", error);
    }
    try {
      signOut();
    } catch (error) {
      console.warn("Failed to update auth state on logout:", error);
    }
    router.replace("/(auth)/LogIn");
  }, [router, signOut]);

  // --- LOAD PROFILE ---
  const loadProfile = useCallback(async () => {
    setLoadingProfile(true);
    setProfileError(null);
    
    try {
      // 1. Get Session from Storage (This is now reliable thanks to the LogIn fix)
      const stored = await AsyncStorage.getItem("userLoggedIn");
      if (!stored) {
        setStoredSession(null);
        setProfileError("Session expired. Please sign in again.");
        setProfileData(null);
        return;
      }

      const parsed: StoredSession = JSON.parse(stored);
      setStoredSession(parsed);

      if (!parsed.token) {
        setProfileError("Missing authentication token. Please log back in.");
        setProfileData(null);
        return;
      }

      // 2. Fetch Profile Data
      const response = await fetch(buildApiUrl("/api/profiles/me"), {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${parsed.token}`,
        },
      });

      // --- FIX: Handle New User Scenarios ---
      // If 404 (Not Found) OR 500 (Server Error), it usually means the profile 
      // row hasn't been created yet. We treat this as "Empty Profile" rather than a crash.
      if (response.status === 404 || response.status === 500) {
        setProfileData(null); // This triggers the "Complete your profile" UI
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        // If it's some other error, we can log it but try not to break the UI
        throw new Error(data?.message || "Failed to load profile.");
      }

      setProfileData(data);
    } catch (error) {
      console.log("Profile Load Note:", error);
      // We don't setProfileError here to avoid showing the red text to new users.
      // The UI will just default to the "Complete Profile" state.
      setProfileData(null);
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  React.useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadProfile();
    setRefreshing(false);
  }, [loadProfile]);

  // --- MEMOS FOR DISPLAY ---
  const displayName = useMemo(() => {
    return (
      profileData?.full_name ||
      storedSession?.user?.name ||
      "Farmer"
    );
  }, [profileData, storedSession]);

  const displayLocation = useMemo(() => {
    const locationParts = [
      profileData?.village || storedSession?.user?.village,
      profileData?.region || storedSession?.user?.region,
    ].filter(Boolean);

    if (locationParts.length === 0) return "";
    return locationParts.join(", ");
  }, [profileData, storedSession]);

  const memberSince = useMemo(() => {
    const dateString =
      profileData?.created_at ||
      storedSession?.user?.created_at ||
      storedSession?.loginTime;

    if (!dateString) return "Member since —";

    const parsedDate = new Date(dateString);
    if (Number.isNaN(parsedDate.getTime())) return "Member since —";

    return `Member since ${parsedDate.getFullYear()}`;
  }, [profileData, storedSession]);

  const formattedFarmSize =
    typeof profileData?.farm_size === "number"
      ? `${profileData.farm_size} ha`
      : "—";

  const profileStats = useMemo(() => [
    { icon: "land-plots", value: formattedFarmSize, label: "Farm Size", color: colors.primary },
    { icon: "sprout", value: profileData?.digital_literacy_level ?? "—", label: "Digital Skill", color: colors.info },
    { icon: "map-marker-radius", value: profileData?.region ?? "—", label: "Region", color: colors.warning },
    { icon: "home-city", value: profileData?.village ?? "—", label: "Village", color: colors.gray500 },
  ], [profileData, colors, formattedFarmSize]);

  const profileImageUri = useMemo(() => {
    return (
      profileData?.avatar_url ||
      storedSession?.user?.avatar_url ||
      FALLBACK_AVATAR
    );
  }, [profileData, storedSession]);

  const mainCrops = [
    { name: "Tomatoes", icon: "food-apple", color: colors.error },
    { name: "Potatoes", icon: "food-variant", color: colors.warning },
    { name: "Maize", icon: "corn", color: colors.success },
    { name: "Cassava", icon: "carrot", color: colors.info },
  ];

  const quickActions = [
    { icon: "weather-cloudy", label: "Forecast", screen: "/weather" },
    { icon: "sprout", label: "My Crops", screen: "/crops" },
    { icon: "robot", label: "AURA", screen: "/chat" },
    { icon: "camera", label: "Scan", screen: "/scan" },
  ];

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Animated Background */}
      <View style={styles.backgroundOverlay}>
        <Animated.View style={[styles.floatingOrb, styles.orb1]} />
        <Animated.View style={[styles.floatingOrb, styles.orb2]} />
      </View>

      <ScrollView 
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
      >
        <Animated.View
          style={{
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          }}
        >
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity 
              style={styles.backButton}
              onPress={() => router.back()}
            >
              <Ionicons name="arrow-back" size={22} color={colors.primary} />
            </TouchableOpacity>
            <Text style={styles.screenTitle}>Profile</Text>
            <TouchableOpacity 
              style={styles.settingsButton}
              onPress={() => router.push('/settings')}
            >
              <Ionicons name="settings-outline" size={22} color={colors.primary} />
            </TouchableOpacity>
          </View>

          {/* Profile Header Card */}
          <View style={styles.profileHeaderCard}>
            <View style={styles.profileHeader}>
              <View style={styles.avatarContainer}>
                <Image
                  source={{ uri: profileImageUri }}
                  style={styles.profileImage}
                />
                <TouchableOpacity 
                  style={styles.editIcon}
                  onPress={() => router.push('/settings')}
                >
                  <Ionicons name="pencil" size={14} color={colors.background} />
                </TouchableOpacity>
              </View>
              
              <View style={styles.profileInfo}>
                <Text style={styles.profileName}>{displayName}</Text>
                <View style={styles.locationContainer}>
                  <Ionicons name="location" size={14} color={colors.primary} />
                  <Text style={styles.profileLocation}>
                    {displayLocation || "Update location"}
                  </Text>
                </View>
                <Text style={styles.memberSince}>{memberSince}</Text>
              </View>
            </View>

            {profileError && (
              <Text style={styles.errorText}>{profileError}</Text>
            )}
          </View>

          {/* Farm Overview Card */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Farmer Overview</Text>
            {loadingProfile ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.loadingText}>Loading your profile...</Text>
              </View>
            ) : profileData ? (
              <View style={styles.statsGrid}>
                {profileStats.map((stat, index) => (
                  <View key={index} style={styles.statCard}>
                    <View style={[styles.statIcon, { backgroundColor: `${stat.color}20` }]}>
                      <MaterialCommunityIcons name={stat.icon as any} size={20} color={stat.color} />
                    </View>
                    <Text style={styles.statValue}>{stat.value}</Text>
                    <Text style={styles.statLabel}>{stat.label}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.emptyStateContainer}>
                <Ionicons name="leaf-outline" size={28} color={colors.primary} />
                <Text style={styles.emptyStateTitle}>Complete your profile</Text>
                <Text style={styles.emptyStateText}>
                  We couldn&apos;t find your farm details yet. Update your profile to get better insights.
                </Text>
                <TouchableOpacity 
                  style={styles.emptyStateButton}
                  onPress={() => router.push('/settings')}
                >
                  <Text style={styles.emptyStateButtonText}>Update Profile</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
          
          {/* Main Crops */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Common Crops</Text>
            <View style={styles.cropsContainer}>
              <View style={styles.cropsGrid}>
                {mainCrops.map((crop, index) => (
                  <View key={index} style={styles.cropItem}>
                    <View style={[styles.cropIcon, { backgroundColor: `${crop.color}20` }]}>
                      <MaterialCommunityIcons name={crop.icon as any} size={18} color={crop.color} />
                    </View>
                    <Text style={styles.cropName}>{crop.name}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {/* Quick Actions */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Quick Actions</Text>
            <View style={styles.actionsGrid}>
              {quickActions.map((action, index) => (
                <TouchableOpacity 
                  key={index} 
                  style={styles.actionButton}
                  onPress={() => router.push(action.screen as any)}
                >
                  <View style={styles.actionIcon}>
                    <MaterialCommunityIcons name={action.icon as any} size={24} color={colors.primary} />
                  </View>
                  <Text style={styles.actionLabel}>{action.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Account Data */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Account & Data</Text>
            
            <TouchableOpacity 
              style={styles.linkItem}
              onPress={() => {}}
            >
              <View style={styles.linkLeft}>
                <View style={[styles.linkIcon, { backgroundColor: `${colors.primary}20` }]}>
                  <Ionicons name="download-outline" size={20} color={colors.primary} />
                </View>
                <Text style={styles.linkText}>Export Farm Data</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.linkItem}
              onPress={() => router.push('/(auth)/privacy')}
            >
              <View style={styles.linkLeft}>
                <View style={[styles.linkIcon, { backgroundColor: `${colors.gray400}20` }]}>
                  <Ionicons name="shield-checkmark-outline" size={20} color={colors.gray400} />
                </View>
                <Text style={styles.linkText}>Privacy & Terms</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Logout */}
          <TouchableOpacity 
            style={styles.logoutButton}
            onPress={() => setShowLogoutModal(true)}
          >
            <Ionicons name="log-out-outline" size={20} color={colors.error} />
            <Text style={styles.logoutText}>Log Out</Text>
          </TouchableOpacity>

          <View style={styles.versionContainer}>
            <Text style={styles.versionText}>UmuhinziHub v1.0.0</Text>
            <Text style={styles.copyright}>© 2025 - Transforming African Agriculture</Text>
          </View>
        </Animated.View>
      </ScrollView>

      {/* Logout Modal */}
      <Modal
        visible={showLogoutModal}
        transparent={true}
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalIcon}>
              <Ionicons name="log-out-outline" size={40} color={colors.error} />
            </View>
            <Text style={styles.modalTitle}>Log Out</Text>
            <Text style={styles.modalMessage}>
              Are you sure you want to log out?
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={styles.modalCancel}
                onPress={() => setShowLogoutModal(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.modalConfirm}
                onPress={handleLogoutConfirm}
              >
                <Text style={styles.modalConfirmText}>Yes, Log Out</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// --- STYLES ---
const createStyles = (colors: ThemeColors) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  backgroundOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  floatingOrb: {
    position: "absolute",
    borderRadius: 999,
  },
  orb1: {
    top: "10%",
    right: "-10%",
    width: 150,
    height: 150,
    backgroundColor: colors.primary,
    opacity: 0.1,
  },
  orb2: {
    bottom: "20%",
    left: "-10%",
    width: 200,
    height: 200,
    backgroundColor: colors.info,
    opacity: 0.08,
  },
  scrollContainer: {
    flexGrow: 1,
    paddingBottom: 30,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: colors.background,
  },
  backButton: {
    padding: 6,
    backgroundColor: `${colors.primary}1A`,
    borderRadius: 8,
  },
  screenTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "bold",
  },
  settingsButton: {
    padding: 6,
    backgroundColor: `${colors.primary}1A`,
    borderRadius: 8,
  },
  profileHeaderCard: {
    backgroundColor: colors.card,
    marginHorizontal: 20,
    marginTop: 20, 
    marginBottom: 16, 
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarContainer: {
    position: "relative",
    marginRight: 16,
  },
  profileImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    borderColor: colors.primary,
  },
  editIcon: {
    position: "absolute",
    bottom: 0,
    right: 0,
    backgroundColor: colors.primary,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: colors.card,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 4,
  },
  locationContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  profileLocation: {
    color: colors.textSecondary,
    fontSize: 14,
    marginLeft: 6,
  },
  memberSince: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  statsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  loadingContainer: {
    gap: 8,
    alignItems: "center",
    paddingVertical: 12,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  errorText: {
    color: colors.error,
    fontSize: 12,
    marginTop: 8,
  },
  statCard: {
    alignItems: "center",
    flex: 1,
  },
  statIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  statValue: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 2,
  },
  statLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    textAlign: "center",
  },
  cropsContainer: {},
  section: {
    backgroundColor: colors.card,
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 16,
  },
  cropsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  cropItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: `${colors.primary}0D`,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: `${colors.primary}`,
  },
  cropIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  cropName: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "500",
  },
  emptyStateContainer: {
    alignItems: "center",
    gap: 8,
  },
  emptyStateTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  emptyStateText: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: "center",
  },
  emptyStateButton: {
    marginTop: 4,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: colors.primary,
  },
  emptyStateButtonText: {
    color: colors.background,
    fontWeight: "600",
  },
  actionsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  actionButton: {
    alignItems: "center",
    flex: 1,
  },
  actionIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: `${colors.primary}1A`,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
    borderWidth: 1,
    borderColor: `${colors.primary}`,
  },
  actionLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    textAlign: "center",
  },
  linkItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  linkLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  linkIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  linkText: {
    color: colors.text,
    fontSize: 16,
    flex: 1,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: 'transparent',
    marginHorizontal: 20,
    marginBottom: 20,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.error,
    gap: 8,
  },
  logoutText: {
    color: colors.error,
    fontSize: 16,
    fontWeight: "600",
  },
  versionContainer: {
    alignItems: "center",
    paddingHorizontal: 20,
  },
  versionText: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 4,
  },
  copyright: {
    color: colors.textSecondary,
    fontSize: 10,
    textAlign: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 24,
    width: "100%",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalIcon: {
    marginBottom: 16,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 8,
    textAlign: "center",
  },
  modalMessage: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  modalCancel: {
    flex: 1,
    backgroundColor: colors.background,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalCancelText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  modalConfirm: {
    flex: 1,
    backgroundColor: colors.error,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  modalConfirmText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "600",
  },
});