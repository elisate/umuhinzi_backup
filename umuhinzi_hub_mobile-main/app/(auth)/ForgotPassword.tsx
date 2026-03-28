import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Link, router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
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
    View,
    ActivityIndicator
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { getThemeColors } from '../../constants/theme';
import { useTheme } from '../../contexts/ThemeContext';
// Import the API utility to construct the correct URL
import { buildApiUrl } from "../../constants/api"; 

const { height: screenHeight } = Dimensions.get("window");

export default function ForgotPassword() {
  const [step, setStep] = useState(1); // 1: Email, 2: Code, 3: New Password
  const [emailOrPhone, setEmailOrPhone] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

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

  // --- HANDLERS ---

  // STEP 1: Request OTP
  const handleSendCode = async () => {
    Keyboard.dismiss();
    if (!emailOrPhone) {
      Alert.alert("Missing Info", "Please enter your email address.");
      return;
    }
    
    setIsLoading(true);

    try {
      // Connect to backend: POST /api/auth/forgot-password
      const response = await fetch(buildApiUrl("/api/auth/forgot-password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailOrPhone }),
      });

      const data = await response.json();

      if (response.ok) {
        setStep(2);
        Alert.alert("Code Sent", "Check your email for the verification code.");
      } else {
        Alert.alert("Error", data.error || "Failed to send code. Please try again.");
      }
    } catch (error) {
      console.error("Forgot Password Error:", error);
      Alert.alert("Network Error", "Unable to connect to the server.");
    } finally {
      setIsLoading(false);
    }
  };

  // STEP 2: Verify Format Locally
  const handleVerifyCode = async () => {
    Keyboard.dismiss();
    
    // Note: The provided backend resets password AND verifies code in the same step.
    // So we perform a length check here and verify the actual code in Step 3.
    if (verificationCode.length !== 6) {
      Alert.alert("Invalid Code", "Please enter the 6-digit code sent to your email.");
      return;
    }

    // Proceed to Step 3 to enter password
    setStep(3);
  };

  // STEP 3: Reset Password
  const handleResetPassword = async () => {
    Keyboard.dismiss();
    if (!newPassword || !confirmPassword) {
      Alert.alert("Missing Info", "Please enter your new password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert("Mismatch", "Passwords do not match.");
      return;
    }
    if (newPassword.length < 6) {
      Alert.alert("Weak Password", "Password must be at least 6 characters.");
      return;
    }

    setIsLoading(true);

    try {
      // Connect to backend: POST /api/auth/reset-password
      const response = await fetch(buildApiUrl("/api/auth/reset-password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailOrPhone,
          otp: verificationCode,
          newPassword: newPassword
        }),
      });

      const data = await response.json();

      if (response.ok) {
        Alert.alert("Success", "Password reset successfully! Please log in.", [
          { text: "Log In", onPress: () => router.replace("/(auth)/LogIn") }
        ]);
      } else {
        // Handle specific errors like "Invalid OTP" or "OTP has expired"
        Alert.alert("Reset Failed", data.error || "Could not reset password.");
        
        // If the code was wrong, user might want to go back to step 2 manually or retry
        if (data.error === "Invalid OTP") {
            // Optional: You could allow them to stay on Step 3 and re-enter, 
            // but the logic relies on the code being correct.
        }
      }
    } catch (error) {
      console.error("Reset Password Error:", error);
      Alert.alert("Network Error", "Unable to connect to the server.");
    } finally {
      setIsLoading(false);
    }
  };

  // --- RENDER CONTENT BASED ON STEP ---
  const getHeaderContent = () => {
    switch (step) {
      case 1: return { title: "Reset Password", sub: "Enter your email" };
      case 2: return { title: "Verification", sub: `Code sent to ${emailOrPhone}` };
      case 3: return { title: "New Password", sub: "Create a secure password" };
      default: return { title: "Reset Password", sub: "" };
    }
  };

  const { title, sub } = getHeaderContent();

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Background Overlay */}
      <View style={styles.backgroundOverlay}>
        <View style={[styles.orb, styles.orb1, { backgroundColor: colors.primary }]} />
        <View style={[styles.orb, styles.orb2, { backgroundColor: colors.info }]} />
      </View>

      {/* Back Button */}
      <TouchableOpacity
        style={[styles.backButton, { backgroundColor: `${colors.primary}15` }]} 
        onPress={() => {
            if (step > 1) setStep(step - 1);
            else router.back();
        }}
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
              { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }
            ]}
          >
            {/* --- HEADER --- */}
            <View style={styles.header}>
              <View style={[styles.iconCircle, { backgroundColor: `${colors.primary}15` }]}>
                {step === 3 ? (
                    <MaterialCommunityIcons name="lock-reset" size={40} color={colors.primary} />
                ) : (
                    <MaterialCommunityIcons name="shield-key" size={40} color={colors.primary} />
                )}
              </View>
              <View style={styles.headerTextContainer}>
                <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
                <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{sub}</Text>
              </View>
            </View>

            {/* --- FORM CONTAINER --- */}
            <View style={styles.formContainer}>
              
              {/* STEP 1: INPUT EMAIL/PHONE */}
              {step === 1 && (
                <>
                  <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Ionicons name="mail" size={18} color={colors.primary} style={styles.inputIcon} />
                    <TextInput
                      style={[styles.input, { color: colors.text }]}
                      placeholder="Email Address"
                      placeholderTextColor={colors.textSecondary}
                      value={emailOrPhone}
                      onChangeText={setEmailOrPhone}
                      autoCapitalize="none"
                      keyboardType="email-address"
                    />
                  </View>
                  
                  <TouchableOpacity
                    style={[styles.button, { backgroundColor: colors.primary }]}
                    onPress={handleSendCode}
                    disabled={isLoading}
                  >
                    {isLoading ? <ActivityIndicator color={colors.background} /> : (
                        <Text style={[styles.buttonText, { color: colors.background }]}>Send Code</Text>
                    )}
                  </TouchableOpacity>
                </>
              )}

              {/* STEP 2: VERIFICATION CODE */}
              {step === 2 && (
                <>
                  <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Ionicons name="keypad" size={18} color={colors.primary} style={styles.inputIcon} />
                    <TextInput
                      style={[styles.input, { color: colors.text, letterSpacing: 4, fontSize: 18 }]}
                      placeholder="000000"
                      placeholderTextColor={colors.textSecondary}
                      value={verificationCode}
                      onChangeText={setVerificationCode}
                      keyboardType="number-pad"
                      maxLength={6}
                      textAlign="center"
                    />
                  </View>

                  <TouchableOpacity
                    style={[styles.button, { backgroundColor: colors.primary }]}
                    onPress={handleVerifyCode}
                    disabled={isLoading}
                  >
                    {isLoading ? <ActivityIndicator color={colors.background} /> : (
                        <Text style={[styles.buttonText, { color: colors.background }]}>Verify Code</Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.resendBtn} onPress={handleSendCode}>
                      <Text style={[styles.linkText, { color: colors.primary }]}>Resend Code</Text>
                  </TouchableOpacity>
                </>
              )}

              {/* STEP 3: NEW PASSWORDS */}
              {step === 3 && (
                <>
                  <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Ionicons name="lock-closed" size={18} color={colors.primary} style={styles.inputIcon} />
                    <TextInput
                      style={[styles.input, { color: colors.text }]}
                      placeholder="New Password"
                      placeholderTextColor={colors.textSecondary}
                      secureTextEntry={!showNewPassword}
                      value={newPassword}
                      onChangeText={setNewPassword}
                    />
                    <TouchableOpacity onPress={() => setShowNewPassword(!showNewPassword)} style={styles.eyeBtn}>
                      <Ionicons name={showNewPassword ? "eye-off" : "eye"} size={18} color={colors.gray400} />
                    </TouchableOpacity>
                  </View>

                  <View style={[styles.inputWrapper, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Ionicons name="shield-checkmark" size={18} color={colors.primary} style={styles.inputIcon} />
                    <TextInput
                      style={[styles.input, { color: colors.text }]}
                      placeholder="Confirm Password"
                      placeholderTextColor={colors.textSecondary}
                      secureTextEntry={!showConfirmPassword}
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                    />
                    <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={styles.eyeBtn}>
                      <Ionicons name={showConfirmPassword ? "eye-off" : "eye"} size={18} color={colors.gray400} />
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={[styles.button, { backgroundColor: colors.primary }]}
                    onPress={handleResetPassword}
                    disabled={isLoading}
                  >
                    {isLoading ? <ActivityIndicator color={colors.background} /> : (
                        <Text style={[styles.buttonText, { color: colors.background }]}>Reset Password</Text>
                    )}
                  </TouchableOpacity>
                </>
              )}

            </View>

            {/* --- FOOTER --- */}
            <View style={styles.footer}>
              <Link href="/(auth)/LogIn">
                <Text style={[styles.linkText, { color: colors.textSecondary, fontSize: 14 }]}>Cancel & Return to Login</Text>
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
    backButton: {
      position: 'absolute',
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
      width: '100%',
      maxWidth: 400,
      alignSelf: 'center',
    },
    header: {
      alignItems: 'center',
      marginBottom: 30,
    },
    headerTextContainer: {
      alignItems: 'center',
    },
    iconCircle: {
      width: 80,
      height: 80,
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
    resendBtn: {
        alignItems: 'center',
        marginTop: 16,
    },
    footer: {
      flexDirection: "row",
      justifyContent: "center",
      marginTop: 24,
      alignItems: "center",
    },
    linkText: {
      fontSize: 14,
      fontWeight: "bold",
    },
  });