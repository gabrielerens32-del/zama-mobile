import { Tabs } from 'expo-router';

import { Ionicons } from '@expo/vector-icons';


export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,

        tabBarActiveTintColor:
          '#ff6600',

        tabBarInactiveTintColor:
          '#777',

        tabBarStyle: {
  position: 'absolute',

  left: 15,

  right: 15,

  bottom: 18,

  height: 72,

  borderRadius: 20,

  paddingBottom: 10,

  paddingTop: 10,

  backgroundColor: '#fff',

  borderTopWidth: 0,

  elevation: 8,
},
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',

          tabBarIcon: ({
            color,
            size,
          }) => (
            <Ionicons
              name="home"
              size={size}
              color={color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Dashboard',

          tabBarIcon: ({
            color,
            size,
          }) => (
            <Ionicons
              name="grid"
              size={size}
              color={color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="food"
        options={{
          title: 'FreshFood',

          tabBarIcon: ({
            color,
            size,
          }) => (
            <Ionicons
              name="fast-food"
              size={size}
              color={color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',

          tabBarIcon: ({
            color,
            size,
          }) => (
            <Ionicons
              name="person"
              size={size}
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}