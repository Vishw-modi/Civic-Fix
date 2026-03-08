import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator, Dimensions, FlatList, Keyboard } from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT, Region } from 'react-native-maps';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';

type LocationResult = {
  latitude: number;
  longitude: number;
  address: string;
};

type Props = {
  onConfirm: (location: LocationResult) => void;
  initialLocation?: { latitude: number; longitude: number } | null;
};

const { width, height } = Dimensions.get('window');

export default function LocationPicker({ onConfirm, initialLocation }: Props) {
  const mapRef = useRef<MapView>(null);
  const [region, setRegion] = useState<Region>({
    latitude: initialLocation?.latitude || 22.3072,
    longitude: initialLocation?.longitude || 73.1812,
    latitudeDelta: 0.005,
    longitudeDelta: 0.005,
  });
  const [address, setAddress] = useState('Fetching address...');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ name: string; lat: number; lon: number }[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);

  // Get user's current location on mount
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          setAddress('Location permission denied');
          setLoading(false);
          return;
        }

        if (!initialLocation) {
          const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          const newRegion = {
            latitude: current.coords.latitude,
            longitude: current.coords.longitude,
            latitudeDelta: 0.005,
            longitudeDelta: 0.005,
          };
          setRegion(newRegion);
          mapRef.current?.animateToRegion(newRegion, 500);
        }
      } catch (error) {
        console.log('Location error:', error);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Reverse geocode when region changes
  useEffect(() => {
    const timer = setTimeout(() => {
      reverseGeocode(region.latitude, region.longitude);
    }, 400); // Debounce

    return () => clearTimeout(timer);
  }, [region.latitude, region.longitude]);

  const reverseGeocode = async (lat: number, lon: number) => {
    try {
      const results = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lon });
      if (results.length > 0) {
        const r = results[0];
        const parts = [r.name, r.street, r.district, r.city, r.region, r.postalCode].filter(Boolean);
        setAddress(parts.join(', ') || `${lat.toFixed(5)}, ${lon.toFixed(5)}`);
      } else {
        setAddress(`${lat.toFixed(5)}, ${lon.toFixed(5)}`);
      }
    } catch (error) {
      setAddress(`${lat.toFixed(5)}, ${lon.toFixed(5)}`);
    }
  };

  // Search locations using expo-location geocoding
  const searchLocation = async (query: string) => {
    setSearchQuery(query);
    if (query.length < 3) {
      setSearchResults([]);
      return;
    }

    setSearching(true);
    try {
      const results = await Location.geocodeAsync(query);
      const mapped = results.slice(0, 5).map((r, i) => ({
        name: query,
        lat: r.latitude,
        lon: r.longitude,
      }));
      setSearchResults(mapped);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const selectSearchResult = (lat: number, lon: number) => {
    const newRegion = { latitude: lat, longitude: lon, latitudeDelta: 0.005, longitudeDelta: 0.005 };
    setRegion(newRegion);
    mapRef.current?.animateToRegion(newRegion, 600);
    setSearchResults([]);
    setSearchQuery('');
    Keyboard.dismiss();
  };

  const goToMyLocation = async () => {
    try {
      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const newRegion = {
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      };
      setRegion(newRegion);
      mapRef.current?.animateToRegion(newRegion, 600);
    } catch (error) {
      console.log('Error getting location:', error);
    }
  };

  const handleConfirm = () => {
    onConfirm({
      latitude: region.latitude,
      longitude: region.longitude,
      address,
    });
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1a73e8" />
        <Text style={styles.loadingText}>Getting your location...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <View style={styles.searchInputWrapper}>
          <Ionicons name="search" size={18} color="#999" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search for a location..."
            placeholderTextColor="#aaa"
            value={searchQuery}
            onChangeText={searchLocation}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => { setSearchQuery(''); setSearchResults([]); }}>
              <Ionicons name="close-circle" size={18} color="#999" />
            </TouchableOpacity>
          )}
        </View>

        {/* Search Results Dropdown */}
        {searchResults.length > 0 && (
          <View style={styles.resultsDropdown}>
            <FlatList
              data={searchResults}
              keyExtractor={(_, i) => String(i)}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.resultItem} onPress={() => selectSearchResult(item.lat, item.lon)}>
                  <Ionicons name="location-outline" size={18} color="#1a73e8" />
                  <Text style={styles.resultText} numberOfLines={1}>
                    {item.name} ({item.lat.toFixed(4)}, {item.lon.toFixed(4)})
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>
        )}
        {searching && <ActivityIndicator style={styles.searchSpinner} size="small" color="#1a73e8" />}
      </View>

      {/* Map */}
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={PROVIDER_DEFAULT}
        initialRegion={region}
        onRegionChangeComplete={(r) => setRegion(r)}
        showsUserLocation
        showsMyLocationButton={false}
      />

      {/* Fixed Center Pin */}
      <View style={styles.markerFixed} pointerEvents="none">
        <Ionicons name="location" size={40} color="#d93025" />
        <View style={styles.markerDot} />
      </View>

      {/* My Location Button */}
      <TouchableOpacity style={styles.myLocationButton} onPress={goToMyLocation} activeOpacity={0.8}>
        <Ionicons name="locate" size={22} color="#1a73e8" />
      </TouchableOpacity>

      {/* Bottom Address Card */}
      <View style={styles.bottomCard}>
        <View style={styles.addressRow}>
          <Ionicons name="location-sharp" size={20} color="#1a73e8" />
          <Text style={styles.addressText} numberOfLines={2}>{address}</Text>
        </View>
        <Text style={styles.coordsText}>
          {region.latitude.toFixed(5)}, {region.longitude.toFixed(5)}
        </Text>
        <TouchableOpacity style={styles.confirmButton} onPress={handleConfirm} activeOpacity={0.8}>
          <Ionicons name="checkmark-circle" size={20} color="#FFF" />
          <Text style={styles.confirmButtonText}>Confirm Location</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f5f7fa' },
  loadingText: { marginTop: 12, color: '#666', fontSize: 14 },

  // Search
  searchContainer: { position: 'absolute', top: 10, left: 15, right: 15, zIndex: 10 },
  searchInputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF', borderRadius: 12, paddingHorizontal: 14, height: 48, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 6, elevation: 5, gap: 10 },
  searchInput: { flex: 1, fontSize: 15, color: '#333' },
  searchSpinner: { position: 'absolute', top: 15, right: 24 },
  resultsDropdown: { backgroundColor: '#FFF', borderRadius: 12, marginTop: 6, maxHeight: 200, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 6, elevation: 5 },
  resultItem: { flexDirection: 'row', alignItems: 'center', padding: 14, borderBottomWidth: 1, borderBottomColor: '#f0f0f0', gap: 10 },
  resultText: { flex: 1, fontSize: 14, color: '#333' },

  // Map
  map: { flex: 1 },

  // Fixed center pin
  markerFixed: { position: 'absolute', top: '50%', left: '50%', marginLeft: -20, marginTop: -45, alignItems: 'center' },
  markerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#d93025', marginTop: -6 },

  // My Location button
  myLocationButton: { position: 'absolute', right: 15, bottom: 200, backgroundColor: '#FFF', width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4, elevation: 4 },

  // Bottom card
  bottomCard: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#FFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 30, shadowColor: '#000', shadowOffset: { width: 0, height: -3 }, shadowOpacity: 0.15, shadowRadius: 10, elevation: 10 },
  addressRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 4 },
  addressText: { flex: 1, fontSize: 15, color: '#333', lineHeight: 22 },
  coordsText: { fontSize: 12, color: '#999', marginLeft: 30, marginBottom: 15 },
  confirmButton: { backgroundColor: '#1a73e8', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', padding: 15, borderRadius: 12, gap: 8 },
  confirmButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
});
