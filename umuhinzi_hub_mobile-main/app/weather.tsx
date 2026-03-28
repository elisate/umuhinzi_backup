import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Location from 'expo-location';
import { router } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { API_BASE_URL } from "../constants/api";
import { getThemeColors, ThemeColors } from "../constants/theme";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";

const { width: screenWidth } = Dimensions.get("window");

// --- 1. FARMER TRANSLATION LOGIC ---

// Translate Temp to Feeling
const getTempLabel = (temp: number) => {
  if (temp <= 16) return "Gikonje (Cold)";
  if (temp <= 23) return "Biraringaniye (Mild)";
  if (temp <= 28) return "Harashyushye (Warm)";
  return "Ishyushye Cyane (Hot)";
};

// Translate Wind Speed
const getWindLabel = (speed: number) => {
  if (speed <= 5) return "Umuyaga Muke";
  if (speed <= 15) return "Umuyaga Uringaniye";
  return "Umuyaga Mwinshi";
};

// Translate Humidity
const getHumidityLabel = (humidity: number) => {
  if (humidity <= 40) return "Burumye (Dry)";
  if (humidity <= 70) return "Buringaniye (Normal)";
  return "Burashashe (Humid)";
};

// Farming Advice Generator
const generateFarmingAdvice = (code: number, temp: number, wind: number) => {
  // Heavy Wind
  if (wind > 15) {
    return {
      text: "Umuyaga ni mwinshi. Fata ingemwe neza, wirinde gutera imiti uyu munsi.",
      type: "warning",
      icon: "weather-windy"
    };
  }
  // Rain / Storm
  if (code >= 200 && code < 600) {
    return {
      text: "Imvura iragwa. Rinda imyaka yawe isuri, ufungure imiyoboro y'amazi.",
      type: "rain",
      icon: "weather-pouring"
    };
  }
  // Hot Weather
  if (temp > 28) {
    return {
      text: "Izuba ni ryinshi. Shyiraho amazi mu gitondo cya kare cyangwa nimugoroba.",
      type: "alert",
      icon: "thermometer-alert"
    };
  }
  // Cold Weather
  if (temp < 15) {
    return {
      text: "Ikirere kirakonje. Ibihingwa bishobora gukura gahoro.",
      type: "info",
      icon: "snowflake"
    };
  }
  // Good Weather (Default)
  return {
    text: "Ikirere kimeze neza. Ni igihe cyiza cyo gusukura umurima no gusura imyaka.",
    type: "success",
    icon: "sprout"
  };
};

const getWeatherTheme = (code: number) => {
  if (code >= 200 && code < 600) return { colors: ["#2C3E50", "#4CA1AF"], icon: "weather-pouring" }; // Rain/Storm
  if (code >= 600 && code < 700) return { colors: ["#83a4d4", "#b6fbff"], icon: "weather-snowy" }; // Snow
  if (code >= 700 && code < 800) return { colors: ["#3E5151", "#DECBA4"], icon: "weather-fog" }; // Fog
  if (code === 800) return { colors: ["#FF512F", "#F09819"], icon: "weather-sunny" }; // Sunny
  return { colors: ["#606c88", "#3f4c6b"], icon: "weather-cloudy" }; // Clouds
};

// --- TYPES ---
interface WeatherData {
  current: {
    location: string;
    temp: number;
    condition: string;
    code: number;
    description: string;
  };
  hourly: Array<{ id: string; time: string; code: number; temp: number }>;
  daily: Array<{ id: string; day: string; code: number; high: number; low: number; rain: number }>;
  details: { wind: number; humidity: number; pressure: number };
}

// --- VISUAL COMPONENTS ---

const VisualTempBar = ({ temp, styles, min = 10, max = 35 }: { temp: number, styles: any, min?: number, max?: number }) => {
  // Clamp percentage between 0 and 100
  const percentage = Math.min(Math.max(((temp - min) / (max - min)) * 100, 0), 100);
  
  return (
    <View style={styles.tempBarContainer}>
      <Text style={styles.tempBarLabel}>Gikonje</Text>
      <View style={styles.tempBarTrack}>
        <LinearGradient
          colors={['#3498db', '#f1c40f', '#e74c3c']}
          start={{x: 0, y: 0}} end={{x: 1, y: 0}}
          style={StyleSheet.absoluteFill} 
        />
        <View style={[styles.tempBarIndicator, { left: `${percentage}%` }]} />
      </View>
      <Text style={styles.tempBarLabel}>Bishyushye</Text>
    </View>
  );
};

export default function WeatherScreen() {
  const { currentTheme } = useTheme();
  const colors = getThemeColors(currentTheme);
  const { bottom: bottomInset } = useSafeAreaInsets();
  const styles = createStyles(colors, bottomInset);
  const { token } = useAuth();

  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [isLocationModalVisible, setIsLocationModalVisible] = useState(false);
  const [manualCity, setManualCity] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);

  // --- API CALLS ---
  const fetchWeatherFromApi = useCallback(async (lat: number, lon: number) => {
    if (!token) return;
    try {
      const [currentRes, forecastRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/weather/current?latitude=${lat}&longitude=${lon}`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_BASE_URL}/api/weather/forecast?latitude=${lat}&longitude=${lon}`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      if (!currentRes.ok || !forecastRes.ok) throw new Error("Weather service unavailable");

      const currentJson = await currentRes.json();
      const forecastJson = await forecastRes.json();
      const currentData = currentJson.data;
      const forecastData = forecastJson.data;

      const processed: WeatherData = {
        current: {
          location: currentData.name,
          temp: Math.round(currentData.main.temp),
          condition: currentData.weather[0].main,
          description: currentData.weather[0].description,
          code: currentData.weather[0].id,
        },
        hourly: forecastData.list.slice(0, 6).map((item: any, idx: number) => ({
          id: idx.toString(),
          time: idx === 0 ? "Ubu" : `${new Date(item.dt * 1000).getHours()}h`,
          code: item.weather[0].id,
          temp: Math.round(item.main.temp),
        })),
        daily: processDailyForecast(forecastData.list),
        details: {
          wind: Math.round(currentData.wind.speed * 3.6),
          humidity: currentData.main.humidity,
          pressure: currentData.main.pressure,
        },
      };
      setWeatherData(processed);
    } catch (err) {
      console.error(err);
      Alert.alert("Error", "Could not load weather.");
    } finally {
      setRefreshing(false);
    }
  }, [token]);

  const processDailyForecast = (list: any[]) => {
    const dailyMap = new Map();
    list.forEach((item) => {
      const dayKey = new Date(item.dt * 1000).toLocaleDateString("en-US", { weekday: 'short' });
      if (!dailyMap.has(dayKey)) {
        dailyMap.set(dayKey, { temps: [], codes: [], rain: 0 });
      }
      const day = dailyMap.get(dayKey);
      day.temps.push(item.main.temp);
      day.codes.push(item.weather[0].id);
      if (item.rain?.['3h']) day.rain += item.rain['3h'];
    });
    
    // Map English days to Kinyarwanda roughly
    const dayMap: Record<string, string> = { "Mon": "Kuwa 1", "Tue": "Kuwa 2", "Wed": "Kuwa 3", "Thu": "Kuwa 4", "Fri": "Kuwa 5", "Sat": "Kuwa 6", "Sun": "Kuwa 7" };

    return Array.from(dailyMap.entries()).slice(0, 7).map(([key, val]: any, index) => ({
      id: index.toString(),
      day: index === 0 ? "Uyu munsi" : (dayMap[key] || key),
      code: val.codes[Math.floor(val.codes.length / 2)], // Mid-day code
      high: Math.round(Math.max(...val.temps)),
      low: Math.round(Math.min(...val.temps)),
      rain: Math.round(val.rain),
    }));
  };

  // --- LOCATION & INIT ---
  const initLocation = async () => {
    setRefreshing(true);
    if (coords) {
      await fetchWeatherFromApi(coords.lat, coords.lon);
      return;
    }
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        await fetchWeatherFromApi(-1.9441, 30.0619); // Default Kigali
        return;
      }
      const loc = await Location.getCurrentPositionAsync({});
      const newCoords = { lat: loc.coords.latitude, lon: loc.coords.longitude };
      setCoords(newCoords);
      await fetchWeatherFromApi(newCoords.lat, newCoords.lon);
    } catch {
      setRefreshing(false);
    }
  };

  useEffect(() => { initLocation(); }, []);

  const handleManualSubmit = async () => {
    if (!manualCity.trim()) return;
    setIsLocationModalVisible(false);
    setRefreshing(true);
    try {
      const geocoded = await Location.geocodeAsync(manualCity);
      if (geocoded.length > 0) {
        const { latitude, longitude } = geocoded[0];
        setCoords({ lat: latitude, lon: longitude });
        await fetchWeatherFromApi(latitude, longitude);
      } else {
        Alert.alert("Ntibonetse", "Umugi ntabwo ubonetse.");
        setRefreshing(false);
      }
    } catch {
      setRefreshing(false);
    }
  };

  if (!weatherData) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <Text style={{color: colors.textSecondary}}>Loading Weather...</Text>
      </SafeAreaView>
    );
  }

  const theme = getWeatherTheme(weatherData.current.code);
  const advice = generateFarmingAdvice(weatherData.current.code, weatherData.current.temp, weatherData.details.wind);
  const tempLabel = getTempLabel(weatherData.current.temp);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={initLocation} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* --- 1. HERO SECTION (Current Condition) --- */}
        <LinearGradient
          colors={theme.colors as any}
          style={styles.heroContainer}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          {/* Header inside Hero */}
          <View style={styles.heroHeader}>
            <TouchableOpacity onPress={() => router.back()} style={styles.iconButton}>
              <Ionicons name="arrow-back" size={24} color="white" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setIsLocationModalVisible(true)} style={styles.locationButton}>
              <Ionicons name="location" size={18} color="white" />
              <Text style={styles.locationText}>{weatherData.current.location}</Text>
              <Ionicons name="chevron-down" size={16} color="white" />
            </TouchableOpacity>
            <TouchableOpacity onPress={initLocation} style={styles.iconButton}>
              <Ionicons name="refresh" size={24} color="white" />
            </TouchableOpacity>
          </View>

          {/* Main Visuals */}
          <View style={styles.heroMain}>
            <MaterialCommunityIcons name={theme.icon as any} size={90} color="white" />
            <View style={styles.heroTextContainer}>
              <Text style={styles.heroTemp}>{weatherData.current.temp}°</Text>
              <Text style={styles.heroLabel}>{tempLabel}</Text>
            </View>
          </View>

          {/* Visual Temp Bar */}
          <VisualTempBar temp={weatherData.current.temp} styles={styles} />
        </LinearGradient>

        {/* --- 2. FARMER ADVICE CARD --- */}
        <View style={[styles.adviceCard, { borderLeftColor: advice.type === 'alert' ? '#FF4444' : advice.type === 'warning' ? '#FFA500' : '#4CAF50' }]}>
          <View style={styles.adviceHeader}>
            <MaterialCommunityIcons name={advice.icon as any} size={28} color={advice.type === 'alert' ? '#FF4444' : advice.type === 'warning' ? '#FFA500' : '#4CAF50'} />
            <Text style={styles.adviceTitle}>Inama y'Umuhinzi</Text>
          </View>
          <Text style={styles.adviceText}>{advice.text}</Text>
        </View>

        {/* --- 3. SIMPLE DETAILS (Wind & Humidity) --- */}
        <View style={styles.detailsRow}>
          <View style={styles.detailCard}>
            <MaterialCommunityIcons name="weather-windy" size={24} color={colors.textSecondary} />
            <Text style={styles.detailValue}>{getWindLabel(weatherData.details.wind)}</Text>
            <Text style={styles.detailLabel}>Umuyaga</Text>
          </View>
          <View style={styles.detailCard}>
            <MaterialCommunityIcons name="water-percent" size={24} color={colors.info} />
            <Text style={styles.detailValue}>{getHumidityLabel(weatherData.details.humidity)}</Text>
            <Text style={styles.detailLabel}>Ubuhehere</Text>
          </View>
        </View>

        {/* --- 4. HOURLY (Simplified) --- */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Mu masaha ari imbere</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hourlyContainer}>
            {weatherData.hourly.map((item) => (
              <View key={item.id} style={styles.hourlyItem}>
                <Text style={styles.hourlyTime}>{item.time}</Text>
                <MaterialCommunityIcons name={getWeatherTheme(item.code).icon as any} size={28} color={colors.text} />
                <Text style={styles.hourlyTemp}>{getTempLabel(item.temp).split(" ")[0]}</Text> 
              </View>
            ))}
          </ScrollView>
        </View>

        {/* --- 5. 7-DAY FORECAST (Visual List) --- */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Iminsi 7 iri imbere</Text>
          <View style={styles.weeklyContainer}>
            {weatherData.daily.map((day) => (
              <View key={day.id} style={styles.dailyRow}>
                <Text style={styles.dayText}>{day.day}</Text>
                <MaterialCommunityIcons name={getWeatherTheme(day.code).icon as any} size={24} color={colors.textSecondary} />
                
                {/* Simple Min/Max Bar Visual */}
                <View style={styles.rangeContainer}>
                  <Text style={styles.rangeText}>{day.low}°</Text>
                  <View style={styles.rangeBarTrack}>
                    <View style={[styles.rangeBarFill, { 
                      left: `${Math.max(0, ((day.low - 10) / 25) * 100)}%`, 
                      width: `${Math.max(10, ((day.high - day.low) / 25) * 100)}%` 
                    }]} />
                  </View>
                  <Text style={[styles.rangeText, { fontWeight: 'bold', color: colors.text }]}>{day.high}°</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

      </ScrollView>

      {/* Manual Location Modal */}
      <Modal visible={isLocationModalVisible} transparent={true} animationType="fade" onRequestClose={() => setIsLocationModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Hindura Ahantu</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Andika Umugi (urugero: Musanze)"
              placeholderTextColor={colors.textSecondary}
              value={manualCity}
              onChangeText={setManualCity}
              autoFocus
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setIsLocationModalVisible(false)}>
                <Text style={styles.modalCancelText}>Kureka</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSubmit} onPress={handleManualSubmit}>
                <Text style={styles.modalSubmitText}>Shakisha</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const createStyles = (colors: ThemeColors, bottomInset: number) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.background,
    },
    scrollContent: {
      paddingBottom: bottomInset + 20,
    },
    // --- HERO ---
    heroContainer: {
      paddingTop: 50, // For status bar
      paddingBottom: 30,
      paddingHorizontal: 20,
      borderBottomLeftRadius: 30,
      borderBottomRightRadius: 30,
    },
    heroHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 20,
    },
    iconButton: {
      padding: 8,
      backgroundColor: 'rgba(255,255,255,0.2)',
      borderRadius: 12,
    },
    locationButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(255,255,255,0.25)',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 20,
      gap: 6,
    },
    locationText: {
      color: 'white',
      fontWeight: 'bold',
      fontSize: 16,
    },
    heroMain: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 25,
    },
    heroTextContainer: {
      marginLeft: 20,
    },
    heroTemp: {
      fontSize: 64,
      fontWeight: 'bold',
      color: 'white',
      lineHeight: 70,
    },
    heroLabel: {
      fontSize: 20,
      color: 'rgba(255,255,255,0.9)',
      fontWeight: '500',
    },
    // --- TEMP BAR ---
    tempBarContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 10,
    },
    tempBarLabel: {
      color: 'white',
      fontSize: 12,
      fontWeight: '600',
      width: 70,
      textAlign: 'center',
    },
    tempBarTrack: {
      flex: 1,
      height: 8,
      backgroundColor: 'rgba(255,255,255,0.3)',
      borderRadius: 4,
      marginHorizontal: 10,
      overflow: 'hidden',
      position: 'relative',
    },
    tempBarIndicator: {
      width: 12,
      height: 12,
      borderRadius: 6,
      backgroundColor: 'white',
      position: 'absolute',
      top: -2,
      borderWidth: 2,
      borderColor: 'rgba(0,0,0,0.1)',
    },
    // --- ADVICE CARD ---
    adviceCard: {
      backgroundColor: colors.card,
      marginHorizontal: 20,
      marginTop: -20, // Overlap effect
      borderRadius: 16,
      padding: 20,
      borderLeftWidth: 5,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 4,
    },
    adviceHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 8,
      gap: 10,
    },
    adviceTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: colors.text,
    },
    adviceText: {
      fontSize: 15,
      color: colors.textSecondary,
      lineHeight: 22,
    },
    // --- DETAILS ---
    detailsRow: {
      flexDirection: 'row',
      gap: 15,
      paddingHorizontal: 20,
      marginTop: 20,
    },
    detailCard: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: 16,
      padding: 16,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    detailValue: {
      fontSize: 16,
      fontWeight: 'bold',
      color: colors.text,
      marginTop: 8,
      textAlign: 'center',
    },
    detailLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    // --- SECTIONS ---
    section: {
      marginTop: 25,
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: colors.text,
      marginLeft: 20,
      marginBottom: 15,
    },
    hourlyContainer: {
      paddingHorizontal: 20,
      gap: 12,
    },
    hourlyItem: {
      backgroundColor: colors.card,
      padding: 16,
      borderRadius: 16,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      minWidth: 80,
    },
    hourlyTime: {
      fontSize: 14,
      color: colors.textSecondary,
      marginBottom: 8,
    },
    hourlyTemp: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
      marginTop: 8,
    },
    // --- WEEKLY ---
    weeklyContainer: {
      marginHorizontal: 20,
      backgroundColor: colors.card,
      borderRadius: 20,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    dailyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    dayText: {
      width: 90,
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
    },
    rangeContainer: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      marginLeft: 15,
    },
    rangeText: {
      width: 30,
      fontSize: 14,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    rangeBarTrack: {
      flex: 1,
      height: 6,
      backgroundColor: colors.border,
      borderRadius: 3,
      marginHorizontal: 8,
      overflow: 'hidden',
      position: 'relative',
    },
    rangeBarFill: {
      position: 'absolute',
      height: '100%',
      backgroundColor: colors.primary, // Or use gradient logic if desired
      borderRadius: 3,
    },
    // --- MODAL ---
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    modalContent: { width: '100%', backgroundColor: colors.card, borderRadius: 20, padding: 24 },
    modalTitle: { fontSize: 18, fontWeight: 'bold', color: colors.text, marginBottom: 20, textAlign: 'center' },
    modalInput: { width: '100%', height: 50, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 16, color: colors.text, marginBottom: 20 },
    modalButtons: { flexDirection: 'row', gap: 12 },
    modalCancel: { flex: 1, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
    modalCancelText: { color: colors.text, fontWeight: '600' },
    modalSubmit: { flex: 1, padding: 14, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center' },
    modalSubmitText: { color: 'white', fontWeight: '600' },
  });