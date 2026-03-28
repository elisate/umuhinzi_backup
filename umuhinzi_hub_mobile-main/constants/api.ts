import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * Dynamically determines the backend URL based on the environment.
 * * Priority:
 * 1. Environment Variable (Production/Preview builds)
 * 2. Expo Host URI (Development on physical device - Auto detects LAN IP)
 * 3. Android Emulator Loopback (10.0.2.2)
 * 4. Localhost (iOS Simulator)
 */
const getBaseUrl = () => {
  // 1. If you set EXPO_PUBLIC_API_BASE_URL in .env, use it (Best for Production)
  if (process.env.EXPO_PUBLIC_API_BASE_URL) {
    return process.env.EXPO_PUBLIC_API_BASE_URL;
  }

  // 2. Development Mode: Auto-detect LAN IP from Expo
  // 'hostUri' contains the IP and port of your computer (e.g., 192.168.1.5:8081)
  const hostUri = Constants.expoConfig?.hostUri;
  
  if (hostUri) {
    const ip = hostUri.split(":")[0]; // Extract just the IP address
    // Assuming your backend runs on port 3000
    return `http://${ip}:4000`;
  }

  // 3. Fallback for Android Emulator (if not running via Expo Go)
  if (Platform.OS === "android") {
    return "http://10.0.2.2:4000";
  }

  // 4. Fallback for iOS Simulator
  return "http://localhost:4000";
};

export const API_BASE_URL = getBaseUrl();

export const buildApiUrl = (path: string) => {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
};

// Debug log to help you verify the connection
console.log(`API Base URL set to: ${API_BASE_URL}`);