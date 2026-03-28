import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from 'expo-location';
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { buildApiUrl } from "../../constants/api";
import { getThemeColors, ThemeColors } from "../../constants/theme";
import { useTheme } from "../../contexts/ThemeContext";

type CropForm = {
  cropName: string;
  variety: string;
  plantingDate: string;
  expectedHarvest: string;
  location: string;
  notes: string;
};

const initialDate = new Date().toISOString().split("T")[0];

export default function NewCropScreen() {
  const router = useRouter();
  const { currentTheme } = useTheme();
  const colors = getThemeColors(currentTheme);
  const styles = createStyles(colors);

  const [form, setForm] = useState<CropForm>({
    cropName: "",
    variety: "",
    plantingDate: initialDate,
    expectedHarvest: "",
    location: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const updateForm = (field: keyof CropForm, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const parseDate = (value: string) => {
    if (!value) return null;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }
    return parsed.toISOString();
  };

  // --- AUTO SYNC LOCATION ---
  const handleGetCurrentLocation = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Permission to access location was denied.');
        return;
      }

      const location = await Location.getCurrentPositionAsync({});
      const { latitude, longitude } = location.coords;

      // Reverse Geocode to get a friendly name
      const reverseGeocode = await Location.reverseGeocodeAsync({ latitude, longitude });
      
      if (reverseGeocode.length > 0) {
        const address = reverseGeocode[0];
        // Construct a readable location string (e.g., "Musanze, Rwanda" or "Kigali")
        const locationName = [address.city, address.region, address.country]
          .filter(Boolean)
          .join(', ');
        
        updateForm('location', locationName || `${latitude}, ${longitude}`);
      } else {
        updateForm('location', `${latitude}, ${longitude}`);
      }

    } catch (error) {
      Alert.alert('Error', 'Could not fetch location. Please enter manually.');
    } finally {
      setLocating(false);
    }
  };

  const handleSave = async () => {
    setErrorMessage(null);

    if (!form.cropName.trim()) {
      Alert.alert("Missing information", "Crop name is required.");
      return;
    }

    if (!form.plantingDate.trim()) {
      Alert.alert("Missing information", "Please provide the planting date.");
      return;
    }

    const plantingISO = parseDate(form.plantingDate.trim());
    if (!plantingISO) {
      Alert.alert("Invalid date", "Please use YYYY-MM-DD format for planting date.");
      return;
    }

    const expectedISO = form.expectedHarvest.trim()
      ? parseDate(form.expectedHarvest.trim())
      : undefined;

    if (form.expectedHarvest.trim() && !expectedISO) {
      Alert.alert("Invalid date", "Please use YYYY-MM-DD for expected harvest.");
      return;
    }

    try {
      setSaving(true);
      const storedSession = await AsyncStorage.getItem("userLoggedIn");

      if (!storedSession) {
        Alert.alert("Not signed in", "Please log back in to add a crop.");
        return;
      }

      const parsedSession = JSON.parse(storedSession);
      const token: string | undefined = parsedSession?.token;

      if (!token) {
        Alert.alert("Missing token", "We could not find your session token. Please sign in again.");
        return;
      }

      const response = await fetch(buildApiUrl("/api/crops"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          crop_name: form.cropName.trim(),
          variety: form.variety.trim() || undefined,
          planting_date: plantingISO,
          expected_harvest: expectedISO,
          location: form.location.trim() || undefined,
          notes: form.notes.trim() || undefined,
        }),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(payload?.message || "Failed to save crop.");
      }

      Alert.alert("Success", `${form.cropName.trim()} was added to your farm.`, [
        {
          text: "View crops",
          onPress: () => router.replace("/(tabs)/crops"),
        },
      ]);
    } catch (error) {
      console.error("Add crop failed:", error);
      const message =
        error instanceof Error ? error.message : "Something went wrong while saving.";
      setErrorMessage(message);
      Alert.alert("Unable to save", message);
    } finally {
      setSaving(false);
    }
  };

  const isSaveDisabled = !form.cropName.trim() || !form.plantingDate.trim() || saving;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add New Crop</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Crop Details</Text>

          {errorMessage && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Crop Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., Maize Field A"
              value={form.cropName}
              onChangeText={(value) => updateForm("cropName", value)}
              placeholderTextColor={colors.textSecondary}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Variety</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., Hybrid 621"
              value={form.variety}
              onChangeText={(value) => updateForm("variety", value)}
              placeholderTextColor={colors.textSecondary}
            />
          </View>

          <View style={styles.row}>
            <View style={[styles.inputGroup, styles.rowItem]}>
              <Text style={styles.label}>Planting Date *</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                value={form.plantingDate}
                onChangeText={(value) => updateForm("plantingDate", value)}
                placeholderTextColor={colors.textSecondary}
                keyboardType="numbers-and-punctuation"
              />
            </View>
            <View style={[styles.inputGroup, styles.rowItem]}>
              <Text style={styles.label}>Expected Harvest</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                value={form.expectedHarvest}
                onChangeText={(value) => updateForm("expectedHarvest", value)}
                placeholderTextColor={colors.textSecondary}
                keyboardType="numbers-and-punctuation"
              />
            </View>
          </View>

          {/* UPDATED LOCATION INPUT */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Location</Text>
            <View style={styles.locationInputContainer}>
              <TextInput
                style={[styles.input, styles.locationInput]}
                placeholder="e.g., North Field"
                value={form.location}
                onChangeText={(value) => updateForm("location", value)}
                placeholderTextColor={colors.textSecondary}
              />
              <TouchableOpacity 
                style={styles.locationButton} 
                onPress={handleGetCurrentLocation}
                disabled={locating}
              >
                {locating ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons name="location" size={20} color={colors.primary} />
                )}
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Notes</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Add any extra information about this crop..."
              value={form.notes}
              onChangeText={(value) => updateForm("notes", value)}
              placeholderTextColor={colors.textSecondary}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity style={styles.secondaryButton} onPress={() => router.back()}>
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.primaryButton, isSaveDisabled && styles.primaryButtonDisabled]}
            onPress={handleSave}
            disabled={isSaveDisabled}
          >
            {saving ? (
              <ActivityIndicator color={colors.background} />
            ) : (
              <>
                <Ionicons name="save-outline" size={20} color={colors.background} />
                <Text style={styles.primaryButtonText}>Save Crop</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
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
      paddingVertical: 15,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    backButton: {
      padding: 5,
    },
    headerTitle: {
      color: colors.text,
      fontSize: 18,
      fontWeight: "bold",
    },
    placeholder: {
      width: 34,
    },
    container: {
      flex: 1,
      padding: 16,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 16,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 16,
    },
    cardTitle: {
      color: colors.text,
      fontSize: 20,
      fontWeight: "700",
      marginBottom: 16,
    },
    helperBox: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      backgroundColor: `${colors.primary}12`,
      borderWidth: 1,
      borderColor: `${colors.primary}30`,
      borderRadius: 12,
      padding: 12,
      marginBottom: 16,
    },
    helperText: {
      flex: 1,
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 18,
    },
    errorBanner: {
      backgroundColor: `${colors.error}15`,
      borderRadius: 10,
      padding: 10,
      borderWidth: 1,
      borderColor: `${colors.error}30`,
      marginBottom: 16,
    },
    errorText: {
      color: colors.error,
      fontWeight: "600",
    },
    inputGroup: {
      marginBottom: 18,
    },
    label: {
      color: colors.text,
      fontSize: 15,
      fontWeight: "600",
      marginBottom: 8,
    },
    input: {
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 14,
      paddingVertical: 14,
      backgroundColor: colors.background,
      color: colors.text,
      fontSize: 16,
    },
    // New Styles for Location Input
    locationInputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      position: 'relative',
    },
    locationInput: {
      flex: 1,
      paddingRight: 50, // space for the icon
    },
    locationButton: {
      position: 'absolute',
      right: 12,
      padding: 8,
    },
    textArea: {
      minHeight: 120,
    },
    row: {
      flexDirection: "row",
      gap: 12,
    },
    rowItem: {
      flex: 1,
    },
    actions: {
      flexDirection: "row",
      gap: 12,
      marginBottom: 32,
    },
    primaryButton: {
      flex: 1,
      backgroundColor: colors.primary,
      paddingVertical: 16,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 8,
    },
    primaryButtonDisabled: {
      opacity: 0.5,
    },
    primaryButtonText: {
      color: colors.background,
      fontSize: 16,
      fontWeight: "bold",
    },
    secondaryButton: {
      flex: 1,
      backgroundColor: colors.card,
      paddingVertical: 16,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryButtonText: {
      color: colors.text,
      fontSize: 16,
      fontWeight: "600",
    },
  });