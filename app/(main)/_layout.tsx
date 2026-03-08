import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../components/AuthProvider';

export default function MainLayout() {
  const { profile } = useAuth();
  
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: '#007BFF' }}>
      <Tabs.Screen 
        name="index" 
        options={{ 
          title: 'Dashboard',
          tabBarIcon: ({ color }) => <Ionicons name="map" size={24} color={color} />
        }} 
      />
      <Tabs.Screen 
        name="report-issue" 
        options={{ 
          title: 'Report Issue',
          tabBarIcon: ({ color }) => <Ionicons name="add-circle" size={24} color={color} />
        }} 
      />
      <Tabs.Screen 
        name="admin" 
        options={{ 
          title: 'Admin Panel',
          tabBarIcon: ({ color }) => <Ionicons name="shield-checkmark" size={24} color={color} />,
          href: profile?.is_admin ? '/admin' : null,
        }} 
      />
    </Tabs>
  );
}
