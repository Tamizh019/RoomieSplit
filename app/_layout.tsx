import { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StyleSheet, View, ActivityIndicator, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';

import { AppProvider, useApp } from '../services/AppContext';

SplashScreen.preventAutoHideAsync();

function NavigationLayout() {
  const { session, room, biometricsEnabled, signOut, loading: authLoading } = useApp();
  const segments = useSegments() as unknown as string[];
  const router = useRouter();

  const [fontsLoaded] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  // Biometrics Lock Screen state
  const [biometricsPassed, setBiometricsPassed] = useState(false);
  const [checkingBio, setCheckingBio] = useState(false);

  const handleBiometricUnlock = async () => {
    if (checkingBio) return;
    setCheckingBio(true);
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();

      if (hasHardware && isEnrolled) {
        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Unlock RoomieSplit',
          fallbackLabel: 'Use Device Passcode',
        });
        if (result.success) {
          setBiometricsPassed(true);
        }
      } else {
        // Fallback if device has no biometric credentials
        setBiometricsPassed(true);
      }
    } catch (e) {
      console.warn('Biometrics error:', e);
      setBiometricsPassed(true); // Fallback to avoid locking user out
    } finally {
      setCheckingBio(false);
    }
  };

  // Trigger unlock prompt on load if biometrics is enabled and user is logged in
  useEffect(() => {
    if (session && biometricsEnabled && !biometricsPassed) {
      handleBiometricUnlock();
    }
  }, [session, biometricsEnabled]);

  // Hide Splash Screen once fonts and auth initial check are ready
  useEffect(() => {
    async function hideSplash() {
      if (fontsLoaded && !authLoading) {
        await SplashScreen.hideAsync();
      }
    }
    hideSplash();
  }, [fontsLoaded, authLoading]);

  // Handle route redirects based on Auth, Room selection, and Lock states
  useEffect(() => {
    if (authLoading || !fontsLoaded) return;

    const inAuthGroup = segments[0] === 'auth';
    const inRoomSetup = segments[0] === 'room-setup';

    // If biometrics is enabled and not unlocked yet, hold on lock screen
    const isAppLocked = session && biometricsEnabled && !biometricsPassed;
    if (isAppLocked) return;

    if (!session) {
      if (!inAuthGroup) {
        router.replace('/auth' as any);
      }
    } else if (!room) {
      if (!inRoomSetup) {
        router.replace('/room-setup' as any);
      }
    } else {
      if (inAuthGroup || inRoomSetup || segments.length === 0) {
        router.replace('/(tabs)' as any);
      }
    }
  }, [session, room, authLoading, fontsLoaded, segments, biometricsEnabled, biometricsPassed]);

  if (authLoading || !fontsLoaded) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#00D2D3" />
      </View>
    );
  }

  // Render Lock Screen if biometric protection is active and not yet verified
  if (session && biometricsEnabled && !biometricsPassed) {
    return (
      <View style={styles.lockScreen}>
        <View style={styles.lockHeader}>
          <View style={styles.lockIconCircle}>
            <Ionicons name="lock-closed-outline" size={42} color="#00D2D3" />
          </View>
          <Text style={styles.lockTitle}>Roomie<Text style={{ color: '#00D2D3' }}>Split</Text> Locked</Text>
          <Text style={styles.lockSubtitle}>Authenticate to access your roommate ledger.</Text>
        </View>

        <View style={styles.lockActions}>
          <TouchableOpacity style={styles.unlockButton} onPress={handleBiometricUnlock}>
            <Ionicons name="finger-print-outline" size={20} color="#0F172A" />
            <Text style={styles.unlockButtonText}>Tap to Unlock</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.lockSignOut} onPress={signOut}>
            <Text style={styles.lockSignOutText}>Sign Out of Account</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  return (
    <AppProvider>
      <GestureHandlerRootView style={styles.root}>
        <StatusBar style="light" backgroundColor="#0F172A" />
        <NavigationLayout />
      </GestureHandlerRootView>
    </AppProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0F172A' },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0F172A',
  },
  lockScreen: {
    flex: 1,
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  lockHeader: {
    alignItems: 'center',
    marginBottom: 48,
  },
  lockIconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(0, 210, 211, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0, 210, 211, 0.2)',
    marginBottom: 20,
  },
  lockTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#F8FAFC',
  },
  lockSubtitle: {
    fontSize: 14,
    color: '#94A3B8',
    marginTop: 10,
    textAlign: 'center',
    lineHeight: 20,
  },
  lockActions: {
    width: '100%',
    gap: 16,
  },
  unlockButton: {
    flexDirection: 'row',
    backgroundColor: '#00D2D3',
    height: 52,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  unlockButtonText: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
  },
  lockSignOut: {
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lockSignOutText: {
    color: '#FF6B6B',
    fontSize: 14,
    fontWeight: '600',
  },
});
