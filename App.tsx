import 'react-native-reanimated';
import 'react-native-gesture-handler';
import './src/i18n';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from './src/context/AuthContext'
import { PortalProvider } from '@gorhom/portal';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';

// App.tsx
import React, { useEffect, useState } from 'react';
import { runMigrations } from './src/database/migrations';
import { createNotificationChannels } from './src/services/notificationService';
import { SyncProvider } from './src/context/SyncContext';
import { Platform, StatusBar, useColorScheme, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

// Layout
import { MainLayout } from './src/layouts/MainLayout';
import { colors } from './src/styles/colors';

// Telas TabBar
import { HomeScreen } from './src/screens/HomeScreen';
import { RebanhoScreen } from './src/screens/RebanhoScreen';
import { LactacaoScreen } from './src/screens/LactacaoScreen';
import { ReproducaoScreen } from './src/screens/ReproducaoScreen';
import { PiquetesScreen } from './src/screens/PiquetesScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { PropriedadeProvider, usePropriedade } from './src/context/PropriedadeContext';
import { AnimalDetailScreen } from './src/screens/AnimalDetailScreen';
import { NotificacoesScreen } from './src/screens/NotificacoesScreen';

// Icons SVG
import BuffsLogo from './assets/images/logoBuffs.svg'; 
import { IconeCasa, IconeBufalo, IconeLeite, IconeRepro, IconeCerca } from './src/icons/linha';
import { NfcScannerScreen } from './src/screens/NfcScannerScreen';
import BuffaloLoader from './src/components/BufaloLoader';
import { GrupoDetailScreen } from './src/screens/GrupoDetailScreen';
import { LidaScreen } from './src/screens/LidaScreen';
import { RetornosScreen } from './src/screens/RetornosScreen';


export type RootStackParamList = {
  Login: undefined;
  Signup: undefined;
  AnimalDetail: undefined;
  MainTab: undefined;
  CompleteProfile: undefined;
  NfcScannerScreen: undefined;
  Notificacoes: undefined;
  GrupoDetailScreen: { grupoId: string; nomeGrupo: string; color: string };
  Lida: { tipo: 'pesagem' | 'sanitario' } | undefined;
  Retornos: undefined;
};

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<RootStackParamList>();


// TabBar principal
function MainTab() {
  const { t } = useTranslation('nav');
  // A barra de abas fica acima da área de gestos / botões do Android.
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={{ 
                // --- CABEÇALHO (HEADER) ---
        headerStyle: {
          height: Platform.OS === "ios" ? 90 : 80,
          backgroundColor: colors.brand.primary,
        },
        headerTitleStyle: {
          fontSize: 24,
          fontWeight: "bold",
          color: colors.text.accent,
        },
        headerTitleAlign: "left",

        // --- BARRA DE ABAS (TAB BAR) ---
        tabBarStyle: {
          height: 60 + insets.bottom,
          paddingBottom: insets.bottom + 6,
          paddingTop: 5,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          marginBottom: Platform.OS === "ios" ?  2 : 0,
        },
        tabBarIconStyle: {
          marginTop: 5,
        },

        // --- CORES ATIVAS / INATIVAS ---
        tabBarActiveTintColor: colors.brand.dark,
        tabBarInactiveTintColor: colors.text.muted,
        tabBarHideOnKeyboard: true,
      }}>
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          headerShown: false,
          tabBarLabel: t('tabs.home'),
          tabBarIcon: ({ focused, color, size }) => (
            <IconeCasa
              tamanho={focused ? 26 : 22}
              cor={focused ? colors.text.accent : colors.text.placeholder}
            />
          ),
          headerTitle: () => <BuffsLogo width={80} height={80} />,
        }}
      />
      <Tab.Screen
        name="Rebanho"
        component={RebanhoScreen}
        options={{
          headerShown: false,
          tabBarLabel: t('tabs.herd'),
          tabBarIcon: ({ focused, color, size }) => (
            <IconeBufalo
              tamanho={focused ? 26 : 22}
              cor={focused ? colors.text.accent : colors.text.placeholder}
            />
          )
        }}/>
      <Tab.Screen
        name="Lactação"
        component={LactacaoScreen}
        options={{
          headerShown: false,
          tabBarLabel: t('tabs.lactation'),
          tabBarIcon: ({ focused, color, size }) => (
            <IconeLeite
              tamanho={focused ? 26 : 22}
              cor={focused ? colors.text.accent : colors.text.placeholder}
            />
          )
        }} />
      <Tab.Screen
        name="Reprodução"
        component={ReproducaoScreen}
        options={{
          headerShown: false,
          tabBarLabel: t('tabs.reproduction'),
          tabBarIcon: ({ focused, color, size }) => (
            <IconeRepro
              tamanho={focused ? 26 : 22}
              cor={focused ? colors.text.accent : colors.text.placeholder}
            />
          )
        }}/>
      <Tab.Screen
        name="Piquetes"
        component={PiquetesScreen}
        options={{
          headerShown: false,
          tabBarLabel: t('tabs.paddocks'),
          tabBarIcon: ({ focused, color, size }) => (
            <IconeCerca
              tamanho={focused ? 26 : 22}
              cor={focused ? colors.text.accent : colors.text.placeholder}
            />
          )
        }}/>
    </Tab.Navigator>
  );
}

function AppContent() {
  const { userToken, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' }}>
        <BuffaloLoader />
      </View>
    );
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {!userToken ? (
        <Stack.Screen name="Login" component={LoginScreen} />
      ) : (
        <>
          <Stack.Screen name="MainTab" component={MainTab} />
          <Stack.Screen name="AnimalDetail" component={AnimalDetailScreen} />
          <Stack.Screen name="NfcScannerScreen" component={NfcScannerScreen} options={{ title: 'Scanner NFC' }} />
          <Stack.Screen name="Notificacoes" component={NotificacoesScreen} options={{ title: 'Notificações' }} />
          <Stack.Screen name="GrupoDetailScreen" component={GrupoDetailScreen} />
          <Stack.Screen name="Lida" component={LidaScreen} />
          <Stack.Screen name="Retornos" component={RetornosScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}


function AppWithSync() {
  const { propriedadeSelecionada } = usePropriedade();
  return (
    <SyncProvider propriedadeId={propriedadeSelecionada ?? undefined}>
      <PortalProvider>
        <BottomSheetModalProvider>
          <NavigationContainer>
            <AppContent />
          </NavigationContainer>
        </BottomSheetModalProvider>
      </PortalProvider>
    </SyncProvider>
  );
}

export default function App() {
  const isDarkMode = useColorScheme() === 'dark';
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    runMigrations()
      .then(() => createNotificationChannels())
      .catch(console.error)
      .finally(() => setDbReady(true));
  }, []);

  if (!dbReady) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />

        <AuthProvider>
          <PropriedadeProvider>
            <AppWithSync />
          </PropriedadeProvider>
        </AuthProvider>

      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
