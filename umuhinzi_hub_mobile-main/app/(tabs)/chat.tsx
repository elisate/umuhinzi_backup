import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import * as Speech from 'expo-speech';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_BASE_URL } from '../../constants/api'; 
import { getThemeColors, ThemeColors } from '../../constants/theme';
import { useTheme } from '../../contexts/ThemeContext';

interface Message {
  id: number;
  type: 'ai' | 'user';
  text: string;
  image?: string;
  timestamp: Date;
}

const { width } = Dimensions.get('window');

export default function AuraFarmerChat() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      type: 'ai',
      text: 'Muraho! 🌱 I\'m your farming assistant. Ask me about crops, pests, diseases, or farming techniques.',
      timestamp: new Date()
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [language, setLanguage] = useState('Kinyarwanda');
  const [showLanguages, setShowLanguages] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  
  const scrollViewRef = useRef<ScrollView>(null);

  const { currentTheme } = useTheme();
  const colors = getThemeColors(currentTheme);
  const styles = createStyles(colors);

  const languages = [
    { code: 'Kinyarwanda', name: 'Kinyarwanda' },
    { code: 'English', name: 'English' },
    { code: 'French', name: 'French' },
    { code: 'Swahili', name: 'Swahili' }
  ];

  useEffect(() => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, [messages, isProcessing]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (showLanguages) {
        setShowLanguages(false);
      }
    }, 5000);
    return () => clearTimeout(timeoutId);
  }, [showLanguages]);

  const handleVoiceInput = async () => {
    if (isRecording) {
      await stopRecording();
    } else {
      await startRecording();
    }
  };

  const startRecording = async () => {
    try {
      const permission = await Audio.requestPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Permission Required', 'Please grant microphone permission to use voice input');
        return;
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });
      const { recording: newRecording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      setRecording(newRecording);
      setIsRecording(true);
    } catch (err) {
      console.error('Failed to start recording:', err);
      Alert.alert('Error', 'Failed to start recording.');
    }
  };

  const stopRecording = async () => {
    try {
      if (recording) {
        await recording.stopAndUnloadAsync();
        await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
        setRecording(null);
        setIsRecording(false);
        
        const speechText = "Nkeneye ubufasha ku bihingwa byanjye";
        setInputText(prev => prev ? `${prev} ${speechText}` : speechText);
        Alert.alert('Voice Note', 'Voice recording processed (Mock functionality)');
      }
    } catch (err) {
      console.error('Failed to stop recording:', err);
      setIsRecording(false);
    }
  };

  const handleImagePick = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Permission Required', 'Please grant photo library access');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.5,
      });
      if (!result.canceled && result.assets[0]) {
        setSelectedImage(result.assets[0].uri);
      }
    } catch (err) {
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const handleCameraLaunch = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Permission Required', 'Please grant camera access');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.5,
      });
      if (!result.canceled && result.assets[0]) {
        setSelectedImage(result.assets[0].uri);
      }
    } catch (err) {
      Alert.alert('Error', 'Failed to launch camera');
    }
  };

const sendToBackend = async (userMessage: string, imageUri: string | null) => {
  setIsProcessing(true);

  try {
    let data;
    const endpoint = `${API_BASE_URL}/api/ai/ask`;

    const promptWithLanguage = `(Please reply in ${language}) ${userMessage || 'Analyze this image'}`;

    if (imageUri) {
      const formData = new FormData();
      const filename = imageUri.split('/').pop() || 'image.jpg';
      const match = /\.(\w+)$/.exec(filename);
      const type = match ? `image/${match[1]}` : 'image/jpeg';

      // @ts-ignore: FormData expects specific structure in React Native
      formData.append('file', { uri: imageUri, name: filename, type });
      formData.append('question', promptWithLanguage);
      formData.append('language', language);

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'multipart/form-data',
        },
        body: formData,
      });
      data = await response.json();
    } else {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          question: promptWithLanguage, 
          language: language,
        }),
      });
      data = await response.json();
    }

    if (data.success) {
      setMessages(prev => [...prev, {
        id: Date.now(),
        type: 'ai',
        text: data.advice,
        timestamp: new Date()
      }]);
    } else {
      throw new Error(data.message || 'Server error');
    }

  } catch (error: any) {
    console.error('AI Error:', error);
    
    const errorMessage = language === 'Kinyarwanda' 
      ? 'Mbabarira, sinashoboye kugera ku mukozi w\'ubwenge bw\'artificiel. Ongera ugerageze nyuma.' 
      : 'Sorry, I could not reach the AI assistant. Please try again shortly.';
    
    setMessages(prev => [...prev, {
      id: Date.now(),
      type: 'ai',
      text: `${errorMessage}`,
      timestamp: new Date()
    }]);
  } finally {
    setIsProcessing(false);
  }
};

  const handleSend = () => {
    if (!inputText.trim() && !selectedImage) return;

    Keyboard.dismiss();

    const userMessageText = inputText; 
    const userImage = selectedImage; 

    const userMessageObj: Message = {
      id: Date.now(),
      type: 'user',
      text: userMessageText || (userImage ? '📸 [Image Analysis Request]' : ''),
      image: userImage || undefined,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessageObj]);
    
    setInputText('');
    setSelectedImage(null);
    
    sendToBackend(userMessageText, userImage);
  };
  
  const getLanguageCode = (lang: string) => {
    switch (lang) {
      case 'Kinyarwanda': return 'rw-RW';
      case 'English': return 'en-US';
      case 'French': return 'fr-FR';
      case 'Swahili': return 'sw-KE';
      default: return 'en-US';
    }
  };

  const speakText = async (text: string) => {
    try {
      Speech.stop();
      const langCode = getLanguageCode(language);
      await Speech.speak(text, {
        language: langCode,
        pitch: 1.0,
        rate: 0.9,
      });
    } catch (error) {
      Alert.alert('Speech Error', 'TTS not available on this device.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <KeyboardAvoidingView 
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
          <View style={styles.headerLeft}>
            <View style={[styles.aiIcon, { backgroundColor: `${colors.primary}20` }]}>
              <MaterialCommunityIcons name="brain" size={24} color={colors.primary} />
              <View style={[styles.statusDot, { backgroundColor: colors.success, borderColor: colors.background }]} />
            </View>
            <View>
              <Text style={[styles.headerTitle, { color: colors.primary }]}>Umuhinzi AI</Text>
              <View style={styles.headerSubtitle}>
                <Ionicons name="flash" size={10} color={colors.primary} />
                <Text style={[styles.headerSubtitleText, { color: colors.primary }]}>Online • {language}</Text>
              </View>
            </View>
          </View>
          
          <View style={styles.headerRight}>
            <TouchableOpacity 
              style={[styles.languageDropdown, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => setShowLanguages(!showLanguages)}
            >
              <Text style={[styles.languageText, { color: colors.text }]}>{language}</Text>
              <Ionicons name="chevron-down" size={16} color={colors.primary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Language Selector Modal */}
        {showLanguages && (
          <View style={[styles.languageModal, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {languages.map((lang) => (
              <TouchableOpacity
                key={lang.code}
                style={[
                  styles.languageOption,
                  { borderBottomColor: colors.border },
                  language === lang.code && { backgroundColor: `${colors.primary}20` }
                ]}
                onPress={() => {
                  setLanguage(lang.code);
                  setShowLanguages(false);
                }}
              >
                <Text style={[
                  styles.languageOptionText,
                  { color: colors.text },
                  language === lang.code && { color: colors.primary, fontWeight: 'bold' }
                ]}>
                  {lang.name}
                </Text>
                {language === lang.code && (
                  <Ionicons name="checkmark" size={20} color={colors.primary} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Chat Container */}
        <ScrollView 
          ref={scrollViewRef}
          style={styles.chatContainer}
          contentContainerStyle={styles.chatContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((msg) => (
            <View 
              key={msg.id} 
              style={[
                styles.messageRow,
                msg.type === 'user' ? styles.messageRowUser : styles.messageRowAi
              ]}
            >
              {msg.type === 'ai' && (
                <View style={[styles.aiIconSmall, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <MaterialCommunityIcons name="brain" size={16} color={colors.primary} />
                </View>
              )}
              
              <View style={[
                styles.bubble,
                msg.type === 'ai' ? [styles.bubbleAi, { backgroundColor: colors.card, borderColor: colors.border }] : [styles.bubbleUser, { backgroundColor: colors.primary }]
              ]}>
                {msg.image && (
                  <Image 
                    source={{ uri: msg.image }} 
                    style={styles.messageImage}
                    resizeMode="cover"
                  />
                )}
                <Text style={[
                  styles.bubbleText, 
                  msg.type === 'ai' ? { color: colors.text } : { color: colors.white }
                ]}>
                  {msg.text}
                </Text>
                
                {msg.type === 'ai' && (
                  <View style={styles.messageActions}>
                    <TouchableOpacity 
                      style={[styles.actionButton, { backgroundColor: `${colors.primary}10`, borderColor: colors.border }]}
                      onPress={() => speakText(msg.text)}
                    >
                      <Ionicons name="volume-medium" size={16} color={colors.primary} />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
              
              {msg.type === 'user' && (
                <View style={[styles.userIcon, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={[styles.userAvatar, { backgroundColor: colors.primary }]} />
                </View>
              )}
            </View>
          ))}
          
          {isProcessing && (
            <View style={[styles.messageRow, styles.messageRowAi]}>
              <View style={[styles.aiIconSmall, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <MaterialCommunityIcons name="brain" size={16} color={colors.primary} />
              </View>
              <View style={[styles.bubble, styles.bubbleAi, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.typingIndicator}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={[styles.typingText, { color: colors.primary }]}>
                    AI is thinking...
                  </Text>
                </View>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Image Preview */}
        {selectedImage && (
          <View style={[styles.imagePreview, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Image source={{ uri: selectedImage }} style={styles.previewImage} />
            <Text style={[styles.previewText, { color: colors.text }]}>Image attached</Text>
            <TouchableOpacity onPress={() => setSelectedImage(null)} style={styles.removeButton}>
              <Ionicons name="close-circle" size={24} color={colors.error} />
            </TouchableOpacity>
          </View>
        )}

        {/* Input Area */}
        <View style={[styles.inputContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.inputBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <TextInput
              style={[styles.textInput, { color: colors.text }]}
              placeholder="Type a message..."
              placeholderTextColor={colors.textSecondary}
              value={inputText}
              onChangeText={setInputText}
              multiline
              maxLength={500}
            />
            <TouchableOpacity 
              style={[styles.inputIcon, isRecording && [styles.recordingActive, { backgroundColor: `${colors.error}20` }]]}
              onPress={handleVoiceInput}
            >
              <Ionicons 
                name={isRecording ? "stop-circle" : "mic-outline"} 
                size={22} 
                color={isRecording ? colors.error : colors.primary} 
              />
            </TouchableOpacity>
            <TouchableOpacity style={styles.inputIcon} onPress={handleImagePick}>
              <Ionicons name="image-outline" size={22} color={colors.primary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.inputIcon} onPress={handleCameraLaunch}>
              <Ionicons name="camera-outline" size={22} color={colors.primary} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity 
            style={[
              styles.sendButton,
              { backgroundColor: colors.primary },
              (!inputText.trim() && !selectedImage) && [styles.sendButtonDisabled, { backgroundColor: colors.gray400 }]
            ]}
            onPress={handleSend}
            disabled={!inputText.trim() && !selectedImage}
          >
            <Ionicons name="send" size={18} color={colors.white} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  aiIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  statusDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  headerSubtitle: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 10,
    marginTop: 2,
  },
  headerSubtitleText: {
    fontSize: 10,
    marginLeft: 3,
    opacity: 0.8,
  },
  languageDropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  languageText: {
    marginRight: 6,
    fontSize: 12,
    fontWeight: '600',
  },
  languageModal: {
    position: 'absolute',
    top: 70,
    right: 16,
    borderRadius: 12,
    borderWidth: 1,
    zIndex: 1000,
    minWidth: 160,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  languageOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
  },
  languageOptionText: {
    fontSize: 13,
  },
  chatContainer: {
    flex: 1,
  },
  chatContent: {
    padding: 12,
    paddingBottom: 20,
  },
  messageRow: {
    flexDirection: 'row',
    marginBottom: 14,
    alignItems: 'flex-end',
  },
  messageRowAi: {
    justifyContent: 'flex-start',
  },
  messageRowUser: {
    justifyContent: 'flex-end',
  },
  aiIconSmall: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
    borderWidth: 1,
  },
  userIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
    borderWidth: 1,
  },
  userAvatar: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  bubble: {
    borderRadius: 18,
    padding: 12,
    maxWidth: width * 0.75,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
    borderWidth: 1,
  },
  bubbleAi: {
    borderTopLeftRadius: 4,
  },
  bubbleUser: {
    borderTopRightRadius: 4,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
  },
  messageImage: {
    width: '100%',
    height: 180,
    borderRadius: 10,
    marginBottom: 8,
  },
  messageActions: {
    flexDirection: 'row',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 6,
  },
  actionButton: {
    padding: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  typingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  typingText: {
    fontSize: 12,
    marginLeft: 8,
  },
  imagePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  previewImage: {
    width: 50,
    height: 50,
    borderRadius: 6,
  },
  previewText: {
    fontSize: 13,
    marginLeft: 10,
    flex: 1,
  },
  removeButton: {
    padding: 4,
  },
  inputContainer: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  inputBar: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 24,
    paddingHorizontal: 12,
    alignItems: 'center',
    minHeight: 46,
    borderWidth: 1,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    maxHeight: 90,
    paddingVertical: 8,
  },
  inputIcon: {
    padding: 5,
    marginLeft: 4,
  },
  recordingActive: {
    borderRadius: 18,
  },
  sendButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
});