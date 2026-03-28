import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Link, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { buildApiUrl } from "../../constants/api";
import { getThemeColors, ThemeColors } from "../../constants/theme";
import { useTheme } from "../../contexts/ThemeContext";

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface UserData {
  user?: any;
  loginTime?: string;
  token?: string;
}

type ActionType = 'water' | 'fertilize' | 'harvest' | 'spray';

interface CropSummary {
  id: string;
  name: string;
  stage: string;
  nextAction: string;
  actionType: ActionType;
  daysLeft: number;
  health: number;
}

interface CropApiResponse {
  id?: string;
  crop_name?: string;
  status?: string | null;
  expected_harvest?: string | null;
  planting_date?: string | null;
  variety?: string | null;
  location?: string | null;
}

interface HomeStats {
  activeCrops: number;
  dueToday: number;
  healthyPercent: number;
}

interface WeatherSnapshot {
  temperature: number;
  condition: string;
  location: string;
  code: string;
  humidity: number;
  windSpeed: number;
}

// --- HELPER FUNCTIONS ---
const formatStage = (status?: string | null) => {
  if (!status) return 'Planning';
  return status.charAt(0).toUpperCase() + status.slice(1);
};

const determineNextAction = (status?: string | null): { label: string; actionType: ActionType } => {
  switch ((status ?? '').toLowerCase()) {
    case 'planted':
      return { label: 'Irrigate', actionType: 'water' };
    case 'growing':
      return { label: 'Fertilize', actionType: 'fertilize' };
    case 'harvested':
      return { label: 'Post-harvest', actionType: 'harvest' };
    case 'failed':
      return { label: 'Inspect', actionType: 'spray' };
    default:
      return { label: 'Check crop', actionType: 'spray' };
  }
};

const calculateDaysLeft = (targetDate?: string | null) => {
  if (!targetDate) return 0;
  const parsed = new Date(targetDate);
  if (Number.isNaN(parsed.getTime())) return 0;
  const diff = Math.ceil((parsed.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
};

const determineHealthScore = (status?: string | null) => {
  switch ((status ?? '').toLowerCase()) {
    case 'planted':
      return 88;
    case 'growing':
      return 94;
    case 'harvested':
      return 100;
    case 'failed':
      return 40;
    default:
      return 80;
  }
};

const mapCropToSummary = (crop: CropApiResponse): CropSummary => {
  const { label, actionType } = determineNextAction(crop.status);
  const fallbackId = crop.crop_name ? `${crop.crop_name}-${crop.planting_date ?? 'unknown'}` : `crop-${Date.now()}`;

  return {
    id: crop.id ?? fallbackId,
    name: crop.crop_name ?? 'Unnamed crop',
    stage: formatStage(crop.status),
    nextAction: label,
    actionType,
    daysLeft: calculateDaysLeft(crop.expected_harvest),
    health: determineHealthScore(crop.status),
  };
};

const deriveStatsFromCrops = (cropData: CropApiResponse[]): HomeStats => {
  if (!cropData.length) {
    return { activeCrops: 0, dueToday: 0, healthyPercent: 0 };
  }

  const activeCrops = cropData.filter((crop) => {
    const status = (crop.status ?? '').toLowerCase();
    return status !== 'harvested' && status !== 'failed';
  }).length;

  const dueToday = cropData.filter((crop) => {
    const daysLeft = calculateDaysLeft(crop.expected_harvest);
    return daysLeft >= 0 && daysLeft <= 2;
  }).length;

  const healthy = cropData.filter((crop) => (crop.status ?? '').toLowerCase() !== 'failed').length;
  const healthyPercent = Math.round((healthy / cropData.length) * 100);

  return { activeCrops, dueToday, healthyPercent };
};

const mapWeatherConditionToCode = (condition?: string | null) => {
  switch ((condition ?? '').toLowerCase()) {
    case 'clouds':
      return 'cloudy';
    case 'rain':
    case 'drizzle':
    case 'thunderstorm':
      return 'rainy';
    case 'clear':
      return 'sunny';
    default:
      return 'partly-cloudy';
  }
};

const capitalize = (text?: string | null) => {
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const mapWeatherResponse = (apiData: any): WeatherSnapshot => {
  const mainWeather = apiData?.weather?.[0];
  const windSpeedMs = apiData?.wind?.speed ?? 0;

  return {
    temperature: Math.round(apiData?.main?.temp ?? 0),
    condition: capitalize(mainWeather?.description) || 'Clear sky',
    location: apiData?.name || 'Your farm',
    code: mapWeatherConditionToCode(mainWeather?.main),
    humidity: apiData?.main?.humidity ?? 0,
    windSpeed: Math.round(windSpeedMs * 3.6),
  };
};

export default function HomeScreen() {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  
  // --- UNIFIED: Only one modal state ---
  const [isFabModalVisible, setIsFabModalVisible] = useState(false);
  
  const { currentTheme } = useTheme();
  const colors = getThemeColors(currentTheme);
  const { bottom: bottomInset } = useSafeAreaInsets();
  const styles = createStyles(colors, bottomInset);

  const [userData, setUserData] = useState<UserData | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [homeStats, setHomeStats] = useState<HomeStats>({
    activeCrops: 0,
    dueToday: 0,
    healthyPercent: 0,
  });
  const [weatherData, setWeatherData] = useState<WeatherSnapshot | null>(null);
  const [crops, setCrops] = useState<CropSummary[]>([]);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [isHomeLoading, setIsHomeLoading] = useState(false);

  const fetchHomeData = useCallback(async (token: string) => {
    setIsHomeLoading(true);
    setHomeError(null);
    let cropDataSuccess = false;

    try {
      const [cropsResponse, weatherResponse] = await Promise.all([
        fetch(buildApiUrl("/api/crops?limit=5"), {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }),
        fetch(buildApiUrl("/api/weather/current"), {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }),
      ]);

      const cropsPayload = await cropsResponse.json().catch(() => null);

      if (cropsResponse.ok && Array.isArray(cropsPayload?.data)) {
        const cropRecords = cropsPayload.data as CropApiResponse[];
        setCrops(cropRecords.slice(0, 3).map(mapCropToSummary));
        setHomeStats(deriveStatsFromCrops(cropRecords));
        cropDataSuccess = true;
      } else {
        const message = cropsPayload?.message || "Unable to load crops right now.";
        setHomeError(message);
        setCrops([]);
        setHomeStats({ activeCrops: 0, dueToday: 0, healthyPercent: 0 });
      }

      if (weatherResponse.ok) {
        const weatherPayload = await weatherResponse.json().catch(() => null);
        if (weatherPayload?.data) {
          setWeatherData(mapWeatherResponse(weatherPayload.data));
        }
      } else {
        console.warn("Weather request failed:", weatherResponse.status);
      }
    } catch (error) {
      console.error("Failed to fetch home data:", error);
      setHomeError("Something went wrong while syncing your farm data.");
    } finally {
      setIsHomeLoading(false);
    }

    return cropDataSuccess;
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const retrieveUserData = async () => {
      try {
        const storedData = await AsyncStorage.getItem("userLoggedIn");
        if (storedData) {
          const parsedData = JSON.parse(storedData);
          setUserData(parsedData);
          const token = parsedData?.token;
          setSessionToken(token ?? null);
          if (token) {
            await fetchHomeData(token);
          }
        } else {
          setSessionToken(null);
        }
      } catch (error) {
        console.error("Failed to retrieve user data:", error);
        setHomeError("Could not load your session. Please sign in again.");
      }
    };

    retrieveUserData();
  }, [fetchHomeData]);

  const onRefresh = useCallback(() => {
    if (!sessionToken) {
      Alert.alert('Sign in required', 'Please sign in again to refresh your farm data.');
      return;
    }
    setRefreshing(true);
    fetchHomeData(sessionToken)
      .then((success) => {
        if (success) Alert.alert('Updated', 'Farm data refreshed!');
      })
      .catch((error) => {
        console.error("Refresh failed:", error);
        Alert.alert('Oops', 'Unable to refresh farm data right now.');
      })
      .finally(() => setRefreshing(false));
  }, [sessionToken, fetchHomeData]);

  const getGreeting = () => {
    const hour = currentTime.getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  const getActionIcon = (type: string, size = 20) => {
    const iconColor = getActionColor(type);
    switch (type) {
      case 'water': return <Ionicons name="water" size={size} color={iconColor} />;
      case 'fertilize': return <MaterialCommunityIcons name="sprout" size={size} color={iconColor} />;
      case 'spray': return <MaterialCommunityIcons name="spray" size={size} color={iconColor} />;
      case 'harvest': return <MaterialCommunityIcons name="corn" size={size} color={iconColor} />;
      default: return <Ionicons name="calendar" size={size} color={iconColor} />;
    }
  };

  const getActionColor = (type: string) => {
    switch (type) {
      case 'water': return colors.info;
      case 'fertilize': return colors.warning;
      case 'spray': return colors.primary;
      case 'harvest': return colors.error;
      default: return colors.textSecondary;
    }
  };

  const getWeatherIcon = (code: string, size: number, color: string) => {
    switch (code) {
      case 'cloudy': return <Ionicons name="cloudy" size={size} color={color} />;
      case 'rainy': return <Ionicons name="rainy" size={size} color={color} />;
      case 'partly-cloudy': return <Ionicons name="partly-sunny" size={size} color={color} />;
      case 'sunny':
      default:
        return <Ionicons name="sunny" size={size} color={color} />;
    }
  };

  // --- Unified Handler for opening modal ---
  const handleOpenModal = () => {
    setIsFabModalVisible(true);
  };
  
  // --- Helper to close modal and navigate ---
  const handleModalAction = (path: string) => {
    setIsFabModalVisible(false);
    setTimeout(() => {
      router.push(path as any);
    }, 150);
  };



  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* HEADER */}
      <View style={styles.headerBar}>
        <TouchableOpacity 
          style={styles.profileButton}
          onPress={() => router.push('/profile')}
        >
          <Image
            source={{ uri: "https://images.unsplash.com/photo-1577221084711-3f49713cbe14?w=150&h=150&fit=crop&crop=face" }}
            style={styles.profileImage}
          />
          <View style={styles.onlineIndicator} />
        </TouchableOpacity>
        
        <View style={styles.headerTextContainer}>
          <Text style={styles.greetingText}>{getGreeting()}</Text>
          <Text style={styles.userName}>
            {userData?.user?.firstName && userData?.user?.lastName
              ? `${userData.user.firstName} ${userData.user.lastName}`
              : userData?.user?.name || userData?.user?.email?.split('@')[0] || 'Farmer'}
          </Text>
        </View>

        <TouchableOpacity 
          style={styles.notificationButton}
          onPress={() => router.push('/notifications')}
        >
          <View style={styles.notificationIconContainer}>
            <Ionicons name="notifications-outline" size={24} color={colors.text} />
            <View style={styles.notificationBadge}>
              <Text style={styles.notificationText}>3</Text>
            </View>
          </View>
        </TouchableOpacity>
      </View>

      <ScrollView 
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {isHomeLoading && (
          <View style={styles.statusBanner}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.statusText}>Syncing your farm info...</Text>
          </View>
        )}

        {homeError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{homeError}</Text>
          </View>
        )}

        {/* STATS */}
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <View style={[styles.statIconContainer, { backgroundColor: `${colors.primary}15` }]}>
              <MaterialCommunityIcons name="sprout" size={24} color={colors.primary} />
            </View>
            <Text style={styles.statNumber}>{homeStats.activeCrops}</Text>
            <Text style={styles.statLabel}>Active Crops</Text>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconContainer, { backgroundColor: `${colors.warning}15` }]}>
              <Ionicons name="time" size={24} color={colors.warning} />
            </View>
            <Text style={styles.statNumber}>{homeStats.dueToday}</Text>
            <Text style={styles.statLabel}>Due Today</Text>
          </View>

          <View style={styles.statCard}>
            <View style={[styles.statIconContainer, { backgroundColor: `${colors.success}15` }]}>
              <Ionicons name="leaf" size={24} color={colors.success} />
            </View>
            <Text style={styles.statNumber}>{`${homeStats.healthyPercent}%`}</Text>
            <Text style={styles.statLabel}>Healthy</Text>
          </View>
        </View>

        {/* WEATHER CARD */}
        <TouchableOpacity 
          style={styles.weatherCardGradient}
          onPress={() => router.push('/weather')}
          activeOpacity={0.9}
        >
          <View style={styles.weatherCardContent}>
            <View style={styles.weatherLeft}>
              <View style={styles.weatherIconLarge}>
                {getWeatherIcon(weatherData?.code ?? 'partly-cloudy', 48, '#ffffff')}
              </View>
              <View style={styles.weatherMainInfo}>
                <Text style={styles.weatherTemp}>
                  {weatherData ? `${weatherData.temperature}°C` : '--'}
                </Text>
                <Text style={styles.weatherCondition}>
                  {weatherData?.condition ?? 'Weather unavailable'}
                </Text>
                <View style={styles.weatherLocationRow}>
                  <Ionicons name="location" size={14} color="rgba(255,255,255,0.8)" />
                  <Text style={styles.weatherLocation}>
                    {weatherData?.location ?? 'Location unavailable'}
                  </Text>
                </View>
              </View>
            </View>
            
            <View style={styles.weatherRight}>
              <View style={styles.weatherDetail}>
                <Ionicons name="water" size={16} color="rgba(255,255,255,0.9)" />
                <Text style={styles.weatherDetailText}>
                  {weatherData ? `${weatherData.humidity}%` : '--'}
                </Text>
              </View>
              <View style={styles.weatherDetail}>
                <MaterialCommunityIcons name="weather-windy" size={16} color="rgba(255,255,255,0.9)" />
                <Text style={styles.weatherDetailText}>
                  {weatherData ? `${weatherData.windSpeed} km/h` : '--'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.8)" style={{ marginTop: 8 }} />
            </View>
          </View>
        </TouchableOpacity>

        {/* CROPS SECTION */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>My Crops</Text>
            <View style={styles.sectionActions}>
              {/* --- MODIFIED: Add button now triggers the main FAB modal --- */}
              <TouchableOpacity 
                style={styles.addButton}
                onPress={handleOpenModal} 
              >
                <Ionicons name="add-circle" size={20} color={colors.primary} />
                <Text style={styles.addButtonText}>Add</Text>
              </TouchableOpacity>
              <Link href="/crops" asChild>
                <TouchableOpacity style={styles.viewAllButton}>
                  <Text style={styles.viewAllText}>View All</Text>
                  <Ionicons name="arrow-forward" size={16} color={colors.primary} />
                </TouchableOpacity>
              </Link>
            </View>
          </View>
          
          {crops.length > 0 ? (
            <View style={styles.cropsList}>
              {crops.map((crop) => (
                <TouchableOpacity 
                  key={crop.id}
                  style={styles.cropCard}
                  onPress={() => router.push(`/crops/${crop.id}`)}
                  activeOpacity={0.7}
                >
                  <View style={styles.cropCardHeader}>
                    <View style={styles.cropIconWrapper}>
                      <MaterialCommunityIcons name="sprout" size={24} color={colors.primary} />
                    </View>
                    <View style={styles.cropMainInfo}>
                      <Text style={styles.cropName}>{crop.name}</Text>
                      <Text style={styles.cropStage}>{crop.stage} stage</Text>
                    </View>
                    <View style={styles.healthBadge}>
                      <Ionicons name="fitness" size={14} color={colors.success} />
                      <Text style={styles.healthText}>{crop.health}%</Text>
                    </View>
                  </View>
                  
                  <View style={styles.cropCardFooter}>
                    <View style={[styles.actionBadge, { backgroundColor: `${getActionColor(crop.actionType)}15` }]}>
                      {getActionIcon(crop.actionType, 16)}
                      <Text style={[styles.actionBadgeText, { color: getActionColor(crop.actionType) }]}>
                        {crop.nextAction}
                      </Text>
                    </View>
                    <Text style={styles.daysLeftText}>
                      {crop.daysLeft > 0 ? `in ${crop.daysLeft} day${crop.daysLeft !== 1 ? 's' : ''}` : 'Due now'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateTitle}>No crops yet</Text>
              <Text style={styles.emptyStateText}>
                Add your first crop to start tracking progress and tasks.
              </Text>
            </View>
          )}
        </View>

        {/* QUICK ACTIONS GRID */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.quickActionsGrid}>
            <TouchableOpacity 
              style={styles.quickActionCard}
              onPress={() => router.push('/calendar')}
              activeOpacity={0.7}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: `${colors.info}15` }]}>
                <Ionicons name="calendar" size={28} color={colors.info} />
              </View>
              <Text style={styles.quickActionTitle}>Schedule</Text>
              <Text style={styles.quickActionSubtitle}>Plan tasks</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.quickActionCard}
              onPress={() => router.push('/resources')}
              activeOpacity={0.7}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: `${colors.warning}15` }]}>
                <Ionicons name="book" size={28} color={colors.warning} />
              </View>
              <Text style={styles.quickActionTitle}>Resources</Text>
              <Text style={styles.quickActionSubtitle}>Learn more</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* AI */}
        <TouchableOpacity 
          style={styles.aiCard}
          onPress={() => router.push('/chat')}
          activeOpacity={0.9}
        >
          <View style={styles.aiCardContent}>
            <View style={styles.aiIconLarge}>
              <MaterialCommunityIcons name="robot" size={32} color={colors.primary} />
            </View>
            <View style={styles.aiTextContent}>
              <Text style={styles.aiTitle}>AI Farm Assistant</Text>
              <Text style={styles.aiSubtitle}>
                Get instant advice on crop care, pest control, and more
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={24} color={colors.primary} />
          </View>
        </TouchableOpacity>

        <View style={{ height: 20 }} />
      </ScrollView>

      {/* --- MAIN FAB --- */}
      <TouchableOpacity 
        style={styles.fab}
        onPress={handleOpenModal} // Triggers the unified modal
        activeOpacity={0.8}
      >
        <Ionicons name="add" size={32} color="#ffffff" />
      </TouchableOpacity>

      {/* --- UNIFIED QUICK ACTION MODAL --- */}
      <Modal
        visible={isFabModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsFabModalVisible(false)}
      >
        <Pressable 
          style={styles.modalOverlay} 
          onPress={() => setIsFabModalVisible(false)}
        >
          <Pressable style={styles.modalContent}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Quick Actions</Text>
            
            {/* Option 1: Add New Crop */}
            <TouchableOpacity 
              style={styles.modalAction}
              onPress={() => handleModalAction('/crops/newCrop')}
            >
              <View style={[styles.modalActionIcon, { backgroundColor: `${colors.primary}15` }]}>
                <Ionicons name="leaf" size={22} color={colors.primary} />
              </View>
              <View>
                <Text style={styles.modalActionText}>Add New Crop</Text>
                <Text style={styles.modalActionSubtitle}>Start tracking a new crop</Text>
              </View>
            </TouchableOpacity>

            {/* Option 2: Record Activity */}
            <TouchableOpacity 
              style={styles.modalAction}
              onPress={() => handleModalAction('/activities/new')}
            >
              <View style={[styles.modalActionIcon, { backgroundColor: `${colors.info}15` }]}>
                <Ionicons name="list" size={22} color={colors.info} />
              </View>
              <View>
                <Text style={styles.modalActionText}>Record Activity</Text>
                <Text style={styles.modalActionSubtitle}>Log watering, fertilizing, etc.</Text>
              </View>
            </TouchableOpacity>

            {/* Option 3: Scan Plant */}
            <TouchableOpacity 
              style={[styles.modalAction, styles.modalActionLast]}
              onPress={() => handleModalAction('/scan')}
            >
              <View style={[styles.modalActionIcon, { backgroundColor: `${colors.warning}15` }]}>
                <Ionicons name="camera" size={22} color={colors.warning} />
              </View>
              <View>
                <Text style={styles.modalActionText}>Scan Plant</Text>
                <Text style={styles.modalActionSubtitle}>Identify disease or pest</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.modalCancelButton}
              onPress={() => setIsFabModalVisible(false)}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors, bottomInset: number) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  profileButton: {
    position: 'relative',
  },
  profileImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2.5,
    borderColor: colors.primary,
  },
  onlineIndicator: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.success,
    borderWidth: 2,
    borderColor: colors.card,
  },
  headerTextContainer: {
    flex: 1,
    marginLeft: 14,
  },
  greetingText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '500',
  },
  userName: {
    color: colors.text,
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 2,
  },
  notificationButton: {
    padding: 4,
  },
  notificationIconContainer: {
    position: 'relative',
  },
  notificationBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    backgroundColor: colors.error,
    borderRadius: 10,
    width: 20,
    height: 20,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: colors.card,
  },
  notificationText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: "bold",
  },
  container: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 100,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: `${colors.primary}12`,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: `${colors.primary}25`,
    marginBottom: 16,
  },
  statusText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  errorBanner: {
    backgroundColor: `${colors.error}12`,
    borderColor: `${colors.error}30`,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    color: colors.error,
    fontSize: 13,
    fontWeight: '600',
  },
  statsContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  statIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  statNumber: {
    color: colors.text,
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  statLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    textAlign: 'center',
    fontWeight: '500',
  },
  weatherCardGradient: {
    backgroundColor: colors.primary,
    borderRadius: 20,
    padding: 20,
    marginBottom: 24,
    ...Platform.select({
      ios: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  weatherCardContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weatherLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  weatherIconLarge: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  weatherMainInfo: {
    flex: 1,
  },
  weatherTemp: {
    color: '#ffffff',
    fontSize: 36,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  weatherCondition: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  weatherLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  weatherLocation: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13,
  },
  weatherRight: {
    alignItems: 'flex-end',
  },
  weatherDetail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  weatherDetailText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
    fontWeight: '600',
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: 'bold',
    paddingBottom: 4,
  },
  sectionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${colors.primary}15`,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 6,
  },
  addButtonText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  viewAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewAllText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  cropsList: {
    gap: 12,
  },
  emptyState: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  emptyStateTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 6,
    textAlign: 'center',
  },
  emptyStateText: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
  cropCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  cropCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  cropIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: `${colors.primary}15`,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  cropMainInfo: {
    flex: 1,
  },
  cropName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  cropStage: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '500',
  },
  healthBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: `${colors.success}15`,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 4,
  },
  healthText: {
    color: colors.success,
    fontSize: 13,
    fontWeight: 'bold',
  },
  cropCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 6,
  },
  actionBadgeText: {
    fontSize: 14,
    fontWeight: '600',
  },
  daysLeftText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  quickActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  quickActionCard: {
    width: (SCREEN_WIDTH - 44) / 2,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  quickActionIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  quickActionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 4,
    textAlign: 'center',
  },
  quickActionSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  aiCard: {
    backgroundColor: `${colors.primary}08`,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1.5,
    borderColor: `${colors.primary}`,
    marginBottom: 10,
  },
  aiCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  aiIconLarge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: `${colors.primary}20`,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  aiTextContent: {
    flex: 1,
  },
  aiTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  aiSubtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  alertCard: {
    backgroundColor: `${colors.error}08`,
    borderColor: `${colors.error}30`,
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  alertIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: `${colors.error}20`,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  alertContent: {
    flex: 1,
    marginRight: 12,
  },
  alertTitle: {
    color: colors.error,
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  alertText: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  fab: {
    position: 'absolute',
    bottom: 24 + bottomInset,
    right: 20,
    backgroundColor: colors.primary,
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 12,
      },
      android: {
        elevation: 8,
      },
    }),
  },

  // --- MODAL STYLES ---
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 15,
    paddingBottom: bottomInset + 10,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.1,
        shadowRadius: 3,
      },
      android: {
        elevation: 20,
      },
    }),
  },
  modalHandle: {
    width: 50,
    height: 5,
    backgroundColor: colors.border,
    borderRadius: 2.5,
    alignSelf: 'center',
    marginBottom: 15,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
  },
  modalAction: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalActionLast: {
    borderBottomWidth: 0,
  },
  modalActionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  modalActionText: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '600',
  },
  modalActionSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  modalCancelButton: {
    backgroundColor: `${colors.primary}15`,
    borderRadius: 12,
    paddingVertical: 16,
    marginTop: 20,
    alignItems: 'center',
  },
  modalCancelText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: 'bold',
  },
});
