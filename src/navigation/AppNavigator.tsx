// src/navigation/AppNavigator.tsx
import React from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { fontStyle } from '../theme/typography';
import { LogoArtwork } from '../components/Logo';
import { useNewStores } from '../hooks/useNewStores';
import { tabBarHeight } from './tabBarHeight';
import HomeScreen from '../screens/HomeScreen';
import ExploreScreen from '../screens/ExploreScreen';
import SearchScreen from '../screens/SearchScreen';
import ProductDetailScreen from '../screens/ProductDetailScreen';
import ProfileScreen from '../screens/ProfileScreen';
import SettingsScreen from '../screens/SettingsScreen';
import StoresScreen from '../screens/StoresScreen';
import AccountScreen from './AccountScreen';
import AccountWatcher from './AccountWatcher';
import { RootStackParamList, BottomTabParamList } from '../types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<BottomTabParamList>();

/** Height of the "m" that stands for Home. */
const HOME_MARK_HEIGHT = 17;

function getTabBarIcon(routeName: keyof BottomTabParamList, focused: boolean, color: string, size: number) {
  if (routeName === 'Home') return <LogoArtwork variant="mark" height={HOME_MARK_HEIGHT} color={color} />;
  return <Ionicons name={getIconName(routeName, focused)} size={size} color={color} />;
}

function getIconName(routeName: keyof BottomTabParamList, focused: boolean): keyof typeof Ionicons.glyphMap {
  switch (routeName) {
    case 'Explore':   return focused ? 'compass' : 'compass-outline';
    case 'Search':    return focused ? 'search'  : 'search-outline';
    case 'Profile':   return focused ? 'person'  : 'person-outline';
    default:          return 'ellipse-outline';
  }
}

const TabNavigator = () => {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const height = tabBarHeight(fontScale, insets.bottom, Platform.OS);
  // Loads the store list with the tabs, so the badge does not wait for a store screen.
  const { hasNewStores } = useNewStores();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        // The navigator's active tint also colors the label, which stays in the text color,
        // so the selected icon takes the brand color here.
        tabBarIcon: ({ focused, color, size }) => {
          const icon = getTabBarIcon(route.name, focused, focused ? colors.tabActive : color, size);
          if (route.name !== 'Profile' || !hasNewStores) return icon;
          return (
            <View>
              {icon}
              <View
                testID="profile-tab-icon-badge"
                style={[styles.badge, { backgroundColor: colors.tabActive, borderColor: colors.tabBar }]}
              />
            </View>
          );
        },
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.tabInactive,
        headerShown: false,
        // A tab out of sight does no drawing work. It catches up when the user returns to it.
        freezeOnBlur: true,
        tabBarStyle: {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.border,
          elevation: 0,
          shadowOpacity: 0.05,
          shadowOffset: { width: 0, height: -2 },
          shadowRadius: 8,
          backgroundColor: colors.tabBar,
          ...(height !== undefined && { height }),
        },
        tabBarLabelStyle: {
          fontSize: 11,
          ...fontStyle('500'),
        },
      })}
    >
      <Tab.Screen name="Home"       component={HomeScreen} />
      <Tab.Screen name="Explore"    component={ExploreScreen} />
      <Tab.Screen name="Search"     component={SearchScreen} />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          // Android keeps the old label when it is taken away. iOS goes back to its own,
          // which also says the position of the tab.
          tabBarAccessibilityLabel: hasNewStores ? 'Profile, new stores' : Platform.OS === 'ios' ? undefined : 'Profile',
        }}
      />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  // The border keeps the dot apart from the icon under it.
  badge: { position: 'absolute', top: -2, right: -4, width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
});

const AppNavigator = () => {
  const { colors } = useTheme();

  return (
    <>
      <Stack.Navigator>
        <Stack.Screen
          name="MainTabs"
          component={TabNavigator}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="ProductDetail"
          component={ProductDetailScreen}
          options={{
            title: 'Product Details',
            headerBackTitle: 'Back',
            headerStyle: { backgroundColor: colors.headerBg },
            headerTintColor: colors.headerText,
            headerTitleStyle: { ...fontStyle('600'), color: colors.headerText },
          }}
        />
        <Stack.Screen
          name="Settings"
          component={SettingsScreen}
          options={{
            title: 'Settings',
            headerBackTitle: 'Back',
            headerStyle: { backgroundColor: colors.headerBg },
            headerTintColor: colors.headerText,
            headerTitleStyle: { ...fontStyle('600'), color: colors.headerText },
          }}
        />
        <Stack.Screen
          name="Stores"
          component={StoresScreen}
          options={{
            title: 'Stores',
            headerBackTitle: 'Back',
            headerStyle: { backgroundColor: colors.headerBg },
            headerTintColor: colors.headerText,
            headerTitleStyle: { ...fontStyle('600'), color: colors.headerText },
          }}
        />
        <Stack.Screen
          name="Account"
          component={AccountScreen}
          options={{ headerShown: false, animation: 'slide_from_bottom', gestureEnabled: false }}
        />
      </Stack.Navigator>
      <AccountWatcher />
    </>
  );
};

export default AppNavigator;