import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, Image, ScrollView, Alert, ActivityIndicator, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import MapView, { Marker } from 'react-native-maps';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../components/AuthProvider';
import { useRouter } from 'expo-router';
import { decode } from 'base64-arraybuffer';
import * as FileSystem from 'expo-file-system/legacy';

const ISSUE_TYPES = ['Pothole', 'Garbage', 'Road Damage', 'Broken Streetlight', 'Water Leak', 'Other'];

export default function ReportIssue() {
  const { user } = useAuth();
  const router = useRouter();

  const [title, setTitle] = useState(ISSUE_TYPES[0]);
  const [description, setDescription] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission to access location was denied');
        return;
      }

      let currentLocation = await Location.getCurrentPositionAsync({});
      setLocation({
        latitude: currentLocation.coords.latitude,
        longitude: currentLocation.coords.longitude,
      });
    })();
  }, []);

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Sorry, we need camera permissions to make this work!');
      return;
    }

    let result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 0.5,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      quality: 0.5,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  const submitIssue = async () => {
    if (!title || !description || !location || !image) {
      Alert.alert('Error', 'Please fill all fields, select a location, and attach an image.');
      return;
    }

    setLoading(true);

    try {
      // 1. Upload Image
      const base64 = await FileSystem.readAsStringAsync(image, { encoding: 'base64' });
      const ext = image.substring(image.lastIndexOf(".") + 1);
      const fileName = `${Date.now()}-${user?.id}.${ext}`;
      const filePath = `${fileName}`;
      const contentType = `image/${ext}`;

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('issue-images')
        .upload(filePath, decode(base64), { contentType });

      if (uploadError) throw new Error(`Upload Error: ${uploadError.message}`);

      // 2. Get Public URL
      const { data: { publicUrl } } = supabase.storage
        .from('issue-images')
        .getPublicUrl(filePath);

      // 3. Save to database
      const { error: insertError } = await supabase.from('issues').insert({
        user_id: user?.id,
        title,
        description,
        latitude: location.latitude,
        longitude: location.longitude,
        image_url: publicUrl,
        status: 'Pending'
      });

      if (insertError) throw new Error(`Insert Error: ${insertError.message}`);

      Alert.alert('Success', 'Issue reported successfully!');
      
      // Reset form
      setTitle(ISSUE_TYPES[0]);
      setDescription('');
      setImage(null);
      router.push('/(main)'); // Go back to dashboard

    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container}>
        
        {/* Issue Type Selector */}
        <Text style={styles.label}>Issue Type</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.typeContainer}>
          {ISSUE_TYPES.map((type) => (
            <TouchableOpacity 
              key={type} 
              style={[styles.typeButton, title === type && styles.typeButtonActive]}
              onPress={() => setTitle(type)}
            >
              <Text style={[styles.typeButtonText, title === type && styles.typeButtonTextActive]}>{type}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text style={styles.label}>Description</Text>
        <TextInput
          style={styles.inputArea}
          placeholder="Describe the issue in detail..."
          multiline
          numberOfLines={4}
          value={description}
          onChangeText={setDescription}
        />

        <Text style={styles.label}>Photo</Text>
        <View style={styles.photoContainer}>
          {image ? (
            <Image source={{ uri: image }} style={styles.imagePreview} />
          ) : (
            <View style={styles.placeholderImage}>
              <Text style={styles.placeholderText}>No photo selected</Text>
            </View>
          )}
          <View style={styles.photoButtons}>
            <TouchableOpacity style={styles.outlineButton} onPress={takePhoto}>
              <Text style={styles.outlineButtonText}>Take Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.outlineButton} onPress={pickImage}>
              <Text style={styles.outlineButtonText}>Gallery</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.label}>Location</Text>
        {location ? (
          <View style={styles.mapContainer}>
            <MapView
              style={styles.map}
              initialRegion={{
                latitude: location.latitude,
                longitude: location.longitude,
                latitudeDelta: 0.005,
                longitudeDelta: 0.005,
              }}
              onPress={(e) => setLocation(e.nativeEvent.coordinate)}
            >
              <Marker
                coordinate={location}
                draggable
                onDragEnd={(e) => setLocation(e.nativeEvent.coordinate)}
              />
            </MapView>
            <Text style={styles.mapHint}>Tap or drag the marker to adjust location</Text>
          </View>
        ) : (
          <ActivityIndicator size="small" color="#007BFF" />
        )}

        <TouchableOpacity 
          style={[styles.submitButton, loading && styles.submitButtonDisabled]} 
          onPress={submitIssue} 
          disabled={loading}
        >
          {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.submitButtonText}>Submit Issue</Text>}
        </TouchableOpacity>
        
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingBottom: 40, backgroundColor: '#f5f7fa' },
  label: { fontSize: 14, fontWeight: 'bold', marginTop: 18, marginBottom: 8, color: '#333', textTransform: 'uppercase', letterSpacing: 0.5 },
  typeContainer: { flexDirection: 'row', marginBottom: 10 },
  typeButton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, backgroundColor: '#e8eaed', marginRight: 10 },
  typeButtonActive: { backgroundColor: '#1a73e8' },
  typeButtonText: { color: '#555', fontWeight: '600', fontSize: 13 },
  typeButtonTextActive: { color: '#FFF', fontWeight: 'bold' },
  inputArea: { borderWidth: 1, borderColor: '#ddd', borderRadius: 12, padding: 14, minHeight: 100, textAlignVertical: 'top', backgroundColor: '#FFF', fontSize: 15 },
  photoContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  imagePreview: { width: 100, height: 100, borderRadius: 12, marginRight: 15 },
  placeholderImage: { width: 100, height: 100, borderRadius: 12, backgroundColor: '#e8eaed', justifyContent: 'center', alignItems: 'center', marginRight: 15, borderWidth: 1, borderColor: '#ddd', borderStyle: 'dashed' },
  placeholderText: { color: '#999', fontSize: 12 },
  photoButtons: { flex: 1, gap: 10 },
  outlineButton: { borderWidth: 1.5, borderColor: '#1a73e8', padding: 11, borderRadius: 10, alignItems: 'center' },
  outlineButtonText: { color: '#1a73e8', fontWeight: 'bold' },
  mapContainer: { marginTop: 10, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#ddd' },
  map: { width: '100%', height: 200 },
  mapHint: { textAlign: 'center', color: '#888', fontSize: 12, marginTop: 6, fontStyle: 'italic' },
  submitButton: { backgroundColor: '#1a73e8', padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 30, shadowColor: '#1a73e8', shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.3, shadowRadius: 6, elevation: 4 },
  submitButtonDisabled: { backgroundColor: '#93bdf5' },
  submitButtonText: { color: '#FFF', fontSize: 17, fontWeight: 'bold' },
});
