import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Link, router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { buildApiUrl } from "../../constants/api";
import { getThemeColors } from "../../constants/theme";
import { useTheme } from "../../contexts/ThemeContext";

const { height: screenHeight } = Dimensions.get("window");

export default function SignUp() {
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // --- ANIMATIONS ---
  const fadeAnim = useState(new Animated.Value(0))[0];
  const slideAnim = useState(new Animated.Value(30))[0];

  const { currentTheme } = useTheme();
  const colors = getThemeColors(currentTheme);
  const styles = createStyles(colors);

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

  const handleInputChange = (field: string, value: string) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSignUp = async () => {
    Keyboard.dismiss();
    
    if (!form.fullName || !form.phone || !form.password || !form.confirmPassword) {
      Alert.alert("Missing Info", "Please fill in all required fields.");
      return;
    }

    if (form.password !== form.confirmPassword) {
      Alert.alert("Error", "Passwords do not match.");
      return;
    }

    setIsLoading(true);

    try {
      const payload = {
        name: form.fullName,
        phone: form.phone,
        email: form.email.trim() === "" ? undefined : form.email, 
        password: form.password,
      };

      const response = await fetch(buildApiUrl("/api/auth/register"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (response.ok) {
        Alert.alert("Welcome!", "Account created. Please log in.", [
          { text: "Login", onPress: () => router.replace("/(auth)/LogIn") },
        ]);
      } else {
        Alert.alert("Failed", data.message || "Registration failed.");
      }
    } catch (error) {
      Alert.alert("Error", "Network error. Please check your connection.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.backgroundOverlay}>
        <View style={[styles.orb, styles.orb1, { backgroundColor: colors.primary }]} />
        <View style={[styles.orb, styles.orb2, { backgroundColor: colors.info }]} />
      </View>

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
              }
            ]}
          >
            <View style={styles.header}>
              <View style={[styles.iconCircle, { backgroundColor: `${colors.primary}15` }]}>
                 <MaterialCommunityIcons name="leaf" size={40} color={colors.primary} />
              </View>
              <View style={styles.headerTextContainer}>
                <Text style={[styles.title, { color: colors.text }]}>Create Account</Text>
                <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Sign up to get started</Text>
              </View>
            </View>

            <View style={styles.formContainer}>
              
              <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Ionicons name="person" size={18} color={colors.primary} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  placeholder="Full Name"
                  placeholderTextColor={colors.textSecondary}
                  value={form.fullName}
                  onChangeText={(v) => handleInputChange("fullName", v)}
                />
              </View>

              <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Ionicons name="call" size={18} color={colors.primary} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  placeholder="Phone Number"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="phone-pad"
                  value={form.phone}
                  onChangeText={(v) => handleInputChange("phone", v)}
                />
              </View>

              <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Ionicons name="mail" size={18} color={colors.primary} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  placeholder="Email (Optional)"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={form.email}
                  onChangeText={(v) => handleInputChange("email", v)}
                />
              </View>

              <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Ionicons name="lock-closed" size={18} color={colors.primary} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  placeholder="Password"
                  placeholderTextColor={colors.textSecondary}
                  secureTextEntry={!showPassword}
                  value={form.password}
                  onChangeText={(v) => handleInputChange("password", v)}
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                  <Ionicons name={showPassword ? "eye-off" : "eye"} size={18} color={colors.gray400} />
                </TouchableOpacity>
              </View>

              <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Ionicons name="shield-checkmark" size={18} color={colors.primary} style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { color: colors.text }]}
                  placeholder="Confirm Password"
                  placeholderTextColor={colors.textSecondary}
                  secureTextEntry={!showConfirmPassword}
                  value={form.confirmPassword}
                  onChangeText={(v) => handleInputChange("confirmPassword", v)}
                />
                <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={styles.eyeBtn}>
                  <Ionicons name={showConfirmPassword ? "eye-off" : "eye"} size={18} color={colors.gray400} />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[styles.button, { backgroundColor: colors.primary }]}
                onPress={handleSignUp}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color={colors.background} />
                ) : (
                  <Text style={[styles.buttonText, { color: colors.background }]}>Create Account</Text>
                )}
              </TouchableOpacity>

            </View>

            <View style={styles.footer}>
              <Text style={[styles.footerText, { color: colors.textSecondary }]}>
                Have an account?{" "}
              </Text>
              <Link href="/(auth)/LogIn">
                <Text style={[styles.linkText, { color: colors.primary }]}>Log In</Text>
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
      overflow: 'hidden',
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
    keyboardView: {
      flex: 1,
      justifyContent: "center",
      paddingHorizontal: 24,
    },
    contentContainer: {
      width: '100%',
      maxWidth: 400,
      alignSelf: 'center',
    },
    header: {
      alignItems: 'center',
      marginBottom: 32,
    },
    headerTextContainer: {
      alignItems: 'center',
    },
    iconCircle: {
      width: 60,  
      height: 60,
      borderRadius: 40,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    title: {
      fontSize: 24,
      fontWeight: "bold",
      textAlign: 'center',
    },
    subtitle: {
      fontSize: 14,
      marginTop: 4,
      textAlign: 'center',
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
      height: '100%',
    },
    eyeBtn: {
      padding: 4,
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
      textDecorationLine: 'none',
    },
  });