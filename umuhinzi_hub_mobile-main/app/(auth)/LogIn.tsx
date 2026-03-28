import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Link, router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { API_BASE_URL } from "../../constants/api";
import { getThemeColors } from "../../constants/theme";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../contexts/ThemeContext";

const { height: screenHeight } = Dimensions.get("window");

export default function LogIn() {
  const [emailOrPhone, setEmailOrPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const fadeAnim = useState(new Animated.Value(0))[0];
  const slideAnim = useState(new Animated.Value(30))[0];

  const { currentTheme } = useTheme();
  const colors = getThemeColors(currentTheme);
  const styles = createStyles(colors);

  const { signIn } = useAuth();

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handleLogin = async () => {
    setApiError(null);
    Keyboard.dismiss();

    if (!emailOrPhone || !password) {
      setApiError("Please enter your credentials.");
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailOrPhone.trim(),
          password: password,
        }),
      });

      const responseData = await response.json();

      if (response.ok) {
        try {
          const userData = {
            user: responseData.user || responseData,
            token: responseData.token,
            loginTime: new Date().toISOString(),
          };

          await AsyncStorage.setItem("userLoggedIn", JSON.stringify(userData));



          if (signIn) signIn(responseData.token);
        } catch (storageError) {
          console.error("Storage Error:", storageError);
          setApiError("Failed to save session data.");
        }
      } else {
        if (response.status === 401) {
          setApiError("Invalid email/phone or password.");
        } else if (response.status === 404) {
          setApiError("Account not found. Please sign up.");
        } else {
          setApiError(responseData.message || "Login failed.");
        }
      }
    } catch (error: any) {
      console.error("Login Error:", error);
      if (error.message?.includes("Network request failed")) {
        setApiError(
          "Please check your internet connection. Ensure backend is running and accessible."
        );
      } else {
        setApiError("Something went wrong. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Background Overlay */}
      <View style={styles.backgroundOverlay}>
        <View
          style={[styles.orb, styles.orb1, { backgroundColor: colors.primary }]}
        />
        <View
          style={[styles.orb, styles.orb2, { backgroundColor: colors.info }]}
        />
      </View>

      {/*Back Button */}
      <TouchableOpacity
        style={[styles.backButton, { backgroundColor: `${colors.primary}15` }]}
        onPress={() => router.back()}
      >
        <Ionicons name="arrow-back" size={20} color={colors.primary} />
      </TouchableOpacity>

      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.keyboardView}
        >
          <Animated.View
            style={[
              styles.contentContainer,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            {/* --- HEADER--- */}
            <View style={styles.header}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: `${colors.primary}15` },
                ]}
              >
                <MaterialCommunityIcons
                  name="leaf"
                  size={40}
                  color={colors.primary}
                />
              </View>
              <View style={styles.headerTextContainer}>
                <Text style={[styles.title, { color: colors.text }]}>
                  Welcome Back
                </Text>
                <Text
                  style={[styles.subtitle, { color: colors.textSecondary }]}
                >
                  Log in to your farm dashboard
                </Text>
              </View>
            </View>

            {/* --- ERROR BANNER --- */}
            {apiError && (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: `${colors.error}10`,
                    borderColor: `${colors.error}30`,
                  },
                ]}
              >
                <Ionicons name="alert-circle" size={18} color={colors.error} />
                <Text style={[styles.errorText, { color: colors.error }]}>
                  {apiError}
                </Text>
              </View>
            )}

            {/* --- FORM --- */}
            <View style={styles.formContainer}>
              <View
                style={[
                  styles.inputWrapper,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Ionicons
                  name="person"
                  size={18}
                  color={colors.primary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  placeholder="Phone Number or Email"
                  placeholderTextColor={colors.textSecondary}
                  value={emailOrPhone}
                  onChangeText={(text) => {
                    setEmailOrPhone(text);
                    setApiError(null);
                  }}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>

              <View
                style={[
                  styles.inputWrapper,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Ionicons
                  name="lock-closed"
                  size={18}
                  color={colors.primary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  placeholder="Password"
                  placeholderTextColor={colors.textSecondary}
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    setApiError(null);
                  }}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeBtn}
                >
                  <Ionicons
                    name={showPassword ? "eye-off" : "eye"}
                    size={18}
                    color={colors.gray400}
                  />
                </TouchableOpacity>
              </View>

              {/* Remember Me & Forgot Password Row */}
              <View style={styles.optionsRow}>
                <TouchableOpacity
                  style={styles.rememberMeContainer}
                  onPress={() => setRememberMe(!rememberMe)}
                >
                  <View
                    style={[
                      styles.checkbox,
                      { borderColor: colors.primary },
                      rememberMe && { backgroundColor: colors.primary },
                    ]}
                  >
                    {rememberMe && (
                      <Ionicons
                        name="checkmark"
                        size={12}
                        color={colors.background}
                      />
                    )}
                  </View>
                  <Text
                    style={[styles.optionText, { color: colors.textSecondary }]}
                  >
                    Remember me
                  </Text>
                </TouchableOpacity>

                <Link href="/(auth)/ForgotPassword" asChild>
                  <TouchableOpacity>
                    <Text
                      style={[styles.forgotText, { color: colors.primary }]}
                    >
                      Forgot Password?
                    </Text>
                  </TouchableOpacity>
                </Link>
              </View>

              {/* Login Button */}
              <TouchableOpacity
                style={[
                  styles.button,
                  { backgroundColor: colors.primary },
                  isLoading && styles.buttonDisabled,
                ]}
                onPress={handleLogin}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color={colors.background} />
                ) : (
                  <Text
                    style={[styles.buttonText, { color: colors.background }]}
                  >
                    Log In
                  </Text>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.footer}>
              <Text
                style={[styles.footerText, { color: colors.textSecondary }]}
              >
                New to UmuhinziHub?{" "}
              </Text>
              <Link href="/(auth)/SignUp">
                <Text style={[styles.linkText, { color: colors.primary }]}>
                  Create Account
                </Text>
              </Link>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
    </SafeAreaView>
  );
}

const createStyles = (colors: any) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    backgroundOverlay: {
      ...StyleSheet.absoluteFillObject,
      overflow: "hidden",
    },
    orb: {
      position: "absolute",
      borderRadius: 999,
      opacity: 0.15,
    },
    orb1: {
      top: -50,
      right: -50,
      width: 200,
      height: 200,
    },
    orb2: {
      bottom: -50,
      left: -50,
      width: 250,
      height: 250,
    },
    backButton: {
      position: "absolute",
      top: 50,
      left: 20,
      zIndex: 10,
      padding: 8,
      borderRadius: 12,
    },
    keyboardView: {
      flex: 1,
      justifyContent: "flex-start",
      paddingTop: screenHeight * 0.15,
      paddingHorizontal: 24,
    },
    contentContainer: {
      width: "100%",
      maxWidth: 400,
      alignSelf: "center",
    },
    header: {
      alignItems: "center",
      marginBottom: 30,
    },
    headerTextContainer: {
      alignItems: "center",
    },
    iconCircle: {
      width: 80,
      height: 80,
      borderRadius: 40,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 16,
    },
    title: {
      fontSize: 24,
      fontWeight: "bold",
      textAlign: "center",
    },
    subtitle: {
      fontSize: 14,
      marginTop: 4,
      textAlign: "center",
    },
    errorBanner: {
      flexDirection: "row",
      alignItems: "center",
      borderRadius: 12,
      padding: 10,
      marginBottom: 16,
      borderWidth: 1,
      gap: 8,
    },
    errorText: {
      flex: 1,
      fontSize: 13,
    },
    formContainer: {
      gap: 12,
    },
    inputWrapper: {
      flexDirection: "row",
      alignItems: "center",
      height: 50,
      borderRadius: 12,
      borderWidth: 1,
      paddingHorizontal: 12,
    },
    inputIcon: {
      marginRight: 10,
    },
    input: {
      flex: 1,
      fontSize: 14,
      height: "100%",
    },
    eyeBtn: {
      padding: 4,
    },
    optionsRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginVertical: 4,
    },
    rememberMeContainer: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    checkbox: {
      width: 18,
      height: 18,
      borderRadius: 4,
      borderWidth: 2,
      alignItems: "center",
      justifyContent: "center",
    },
    optionText: {
      fontSize: 13,
    },
    forgotText: {
      fontSize: 13,
      fontWeight: "bold",
    },
    button: {
      height: 50,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 10,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 8,
      elevation: 4,
    },
    buttonDisabled: {
      opacity: 0.7,
    },
    buttonText: {
      fontSize: 16,
      fontWeight: "bold",
    },
    footer: {
      flexDirection: "row",
      justifyContent: "center",
      marginTop: 24,
      alignItems: "center",
    },
    footerText: {
      fontSize: 14,
    },
    linkText: {
      fontSize: 14,
      fontWeight: "bold",
      textDecorationLine: "none",
    },
  });
