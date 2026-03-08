import 'react-native-gesture-handler';
import { Slot, useRouter, useSegments } from 'expo-router';
import { AuthProvider, useAuth } from '../components/AuthProvider';
import { useEffect, useState, useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import * as ExpoSplashScreen from 'expo-splash-screen';
import { SplashScreen as CustomSplashScreen } from '../components/SplashScreen';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, runOnJS } from 'react-native-reanimated';

// Keep the splash screen visible while we fetch resources
ExpoSplashScreen.preventAutoHideAsync().catch(() => {
  /* reloading the app might cause some errors here */
});

const InitialLayout = () => {
  const { session, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (session && inAuthGroup) {
      router.replace('/(main)');
    } else if (!session && !inAuthGroup) {
      router.replace('/(auth)/sign-in');
    }
  }, [session, isLoading, segments]);

  if (isLoading) {
    return null;
  }

  return <Slot />;
};

export default function RootLayout() {
  const [appIsReady, setAppIsReady] = useState(false);
  const [splashVisible, setSplashVisible] = useState(true);
  const splashOpacity = useSharedValue(1);

  const onSplashScreenComplete = useCallback(() => {
    setAppIsReady(true);
  }, []);

  useEffect(() => {
    if (appIsReady) {
      // Once our custom animation cycle is done, hide the native splash
      ExpoSplashScreen.hideAsync().catch(() => {});
      
      // Fine-tuned delay before fading out the custom splash
      const timer = setTimeout(() => {
        splashOpacity.value = withTiming(0, { duration: 600 }, () => {
          runOnJS(setSplashVisible)(false);
        });
      }, 200);
      
      return () => clearTimeout(timer);
    }
  }, [appIsReady]);

  const animatedSplashStyle = useAnimatedStyle(() => ({
    opacity: splashOpacity.value,
  }));

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="auto" translucent={false} backgroundColor="#1a73e8" />
      <AuthProvider>
        <View style={styles.container}>
          <InitialLayout />
          
          {splashVisible && (
            <Animated.View 
              pointerEvents="none" 
              style={[StyleSheet.absoluteFill, styles.splashWrapper, animatedSplashStyle]}
            >
              <CustomSplashScreen onAnimationComplete={onSplashScreenComplete} />
            </Animated.View>
          )}
        </View>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  splashWrapper: {
    zIndex: 9999,
  }
});
