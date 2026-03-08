import React, { useEffect, useState, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, TouchableOpacity, RefreshControl, Image, Platform, Linking, TextInput, Alert, Dimensions } from 'react-native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../components/AuthProvider';
import { Ionicons } from '@expo/vector-icons';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';

type Issue = {
  id: string;
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  image_url: string;
  status: string;
  created_at: string;
};

export default function AdminDashboard() {
  const { profile, user } = useAuth();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  // Selected Issue State
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);
  const bottomSheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['50%', '80%'], []);
  const [adminStatus, setAdminStatus] = useState('Pending');
  const [adminComment, setAdminComment] = useState('');
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    fetchIssues();
    
    const channel = supabase
      .channel('public:issues_admin')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'issues' }, () => {
        fetchIssues();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchIssues = async () => {
    try {
      const { data, error } = await supabase
        .from('issues')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setIssues(data || []);
    } catch (error) {
      console.log('Error fetching issues: ', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const submitUpdate = async () => {
    if(!selectedIssue || !user) return;
    setUpdating(true);
    try {
      await supabase.from('issue_updates').insert({
        issue_id: selectedIssue.id,
        admin_id: user.id,
        old_status: selectedIssue.status,
        new_status: adminStatus,
        comment: adminComment
      });
      await supabase.from('issues').update({ status: adminStatus }).eq('id', selectedIssue.id);
      
      setSelectedIssue({...selectedIssue, status: adminStatus});
      Alert.alert('Success', 'Status updated');
      fetchIssues();
    } catch (e) {
      Alert.alert('Error', 'Failed to update status');
    } finally {
      setUpdating(false);
    }
  };

  const openIssueDetails = (issue: Issue) => {
    setSelectedIssue(issue);
    setAdminStatus(issue.status);
    setAdminComment('');
    bottomSheetRef.current?.expand();
  };

  const openInMaps = () => {
    if (!selectedIssue) return;
    const { latitude, longitude, title } = selectedIssue;
    const label = encodeURIComponent(title);
    const url = Platform.select({
      ios: `maps:0,0?q=${label}&ll=${latitude},${longitude}`,
      android: `geo:0,0?q=${latitude},${longitude}(${label})`,
      default: `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
    });
    // @ts-ignore
    Linking.openURL(url);
  };

  // Metrics logic
  const totalIssues = issues.length;
  const statusCounts = issues.reduce((acc, issue) => {
    acc[issue.status] = (acc[issue.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Pending': return '#fbbc05';
      case 'In Progress': return '#4285f4';
      case 'Resolved': return '#34a853';
      case 'Rejected': return '#ea4335';
      default: return '#9aa0a6';
    }
  };

  const renderProgressBars = () => {
    if (totalIssues === 0) return null;
    
    const statuses = ['Pending', 'In Progress', 'Resolved', 'Rejected'];
    return (
      <View style={styles.chartContainer}>
        {statuses.map(s => {
          const count = statusCounts[s] || 0;
          const percentage = (count / totalIssues) * 100;
          return (
            <View key={s} style={styles.barRow}>
              <Text style={styles.barLabel}>{s} ({count})</Text>
              <View style={styles.barBackground}>
                <View style={[styles.barFill, { width: `${percentage}%`, backgroundColor: getStatusColor(s) }]} />
              </View>
            </View>
          );
        })}
      </View>
    );
  };

  if (!profile?.is_admin) {
    return (
      <View style={styles.unauthorizedContainer}>
        <Ionicons name="lock-closed" size={48} color="#ccc" />
        <Text style={styles.unauthorizedText}>Unauthorized Access</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#333" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.headerTitle}>Overview Analytics</Text>
      <View style={styles.statsContainer}>
        <View style={styles.statBox}>
          <Text style={styles.statNumber}>{totalIssues}</Text>
          <Text style={styles.statLabel}>Total Issues</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statNumber}>{statusCounts['Resolved'] || 0}</Text>
          <Text style={styles.statLabel}>Resolved</Text>
        </View>
      </View>

      {renderProgressBars()}

      <Text style={styles.headerTitle}>All Reports</Text>
      <FlatList
        data={issues}
        keyExtractor={item => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchIssues(); }} />}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.issueCard} onPress={() => openIssueDetails(item)} activeOpacity={0.7}>
            <Image source={{ uri: item.image_url }} style={styles.cardImage} />
            <View style={styles.cardInfo}>
              <Text style={styles.cardTitle} numberOfLines={1}>{item.title}</Text>
              <Text style={styles.cardDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
              <View style={[styles.smallBadge, { backgroundColor: getStatusColor(item.status) + '20' }]}>
                <Text style={{color: getStatusColor(item.status), fontSize: 10, fontWeight: 'bold'}}>{item.status}</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#ccc" />
          </TouchableOpacity>
        )}
      />

      {/* Admin Bottom Sheet */}
      <BottomSheet
        ref={bottomSheetRef}
        index={-1}
        snapPoints={snapPoints}
        enablePanDownToClose={true}
        onChange={(index) => {
          if (index === -1) {
            setSelectedIssue(null);
          }
        }}
        backgroundStyle={styles.sheetBackground}
      >
        <BottomSheetScrollView contentContainerStyle={styles.sheetContent}>
          {selectedIssue ? (
            <>
              {/* Mini Map View */}
              <View style={styles.miniMapContainer}>
                <MapView
                  style={styles.miniMap}
                  provider={PROVIDER_DEFAULT}
                  initialRegion={{
                    latitude: selectedIssue.latitude,
                    longitude: selectedIssue.longitude,
                    latitudeDelta: 0.01,
                    longitudeDelta: 0.01,
                  }}
                  scrollEnabled={false}
                  zoomEnabled={false}
                  pitchEnabled={false}
                  rotateEnabled={false}
                >
                  <Marker coordinate={{ latitude: selectedIssue.latitude, longitude: selectedIssue.longitude }} />
                </MapView>
                <TouchableOpacity style={styles.mapOverlayButton} onPress={openInMaps}>
                  <Ionicons name="navigate" size={16} color="#FFF" />
                  <Text style={styles.mapOverlayText}>Open in Maps</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.sheetTitle}>{selectedIssue.title}</Text>
              <Text style={styles.sheetDescription}>{selectedIssue.description}</Text>

              <View style={styles.adminContainer}>
                <Text style={styles.adminTitle}>Update Status</Text>
                <View style={styles.statusChipsRow}>
                  {['Pending', 'In Progress', 'Resolved', 'Rejected'].map(status => (
                    <TouchableOpacity
                      key={status}
                      style={[styles.statusChip, adminStatus === status && { backgroundColor: getStatusColor(status) + '20', borderColor: getStatusColor(status) }]}
                      onPress={() => setAdminStatus(status)}
                    >
                      <Text style={[styles.statusChipText, adminStatus === status && { color: getStatusColor(status) }]}>{status}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput 
                  style={styles.adminInput}
                  placeholder="Admin comment for history (optional)..."
                  value={adminComment}
                  onChangeText={setAdminComment}
                  multiline
                />
                <TouchableOpacity 
                  style={[styles.submitUpdateButton, updating && { backgroundColor: '#999' }]} 
                  onPress={submitUpdate}
                  disabled={updating}
                >
                  <Text style={styles.submitUpdateText}>{updating ? 'Updating...' : 'Commit Status Update'}</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : null}
        </BottomSheetScrollView>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  unauthorizedContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f0f0f0' },
  unauthorizedText: { fontSize: 18, fontWeight: 'bold', color: '#555', marginTop: 10 },
  headerTitle: { fontSize: 18, fontWeight: 'bold', marginHorizontal: 20, marginTop: 20, marginBottom: 10, color: '#333' },
  
  // Stats
  statsContainer: { flexDirection: 'row', paddingHorizontal: 20, gap: 15, marginBottom: 10 },
  statBox: { flex: 1, backgroundColor: '#FFF', padding: 15, borderRadius: 12, alignItems: 'center', shadowColor: '#000', shadowOffset: {width: 0, height: 1}, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
  statNumber: { fontSize: 24, fontWeight: 'bold', color: '#333' },
  statLabel: { fontSize: 12, color: '#666', marginTop: 4 },
  
  // Custom Graph
  chartContainer: { backgroundColor: '#FFF', marginHorizontal: 20, padding: 15, borderRadius: 12, marginBottom: 10, shadowColor: '#000', shadowOffset: {width: 0, height: 1}, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
  barRow: { marginBottom: 10 },
  barLabel: { fontSize: 12, fontWeight: 'bold', color: '#555', marginBottom: 4 },
  barBackground: { height: 10, backgroundColor: '#f0f0f0', borderRadius: 5, width: '100%', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5 },

  // List
  listContent: { paddingHorizontal: 20, paddingBottom: 40 },
  issueCard: { flexDirection: 'row', backgroundColor: '#FFF', padding: 12, borderRadius: 12, marginBottom: 10, alignItems: 'center', shadowColor: '#000', shadowOffset: {width: 0, height: 1}, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
  cardImage: { width: 50, height: 50, borderRadius: 8, backgroundColor: '#e0e0e0' },
  cardInfo: { flex: 1, marginLeft: 15 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: '#333', marginBottom: 2 },
  cardDate: { fontSize: 12, color: '#888', marginBottom: 6 },
  smallBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },

  // Bottom Sheet
  sheetBackground: { borderTopLeftRadius: 20, borderTopRightRadius: 20, shadowColor: '#000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.1, shadowRadius: 10, elevation: 10 },
  sheetContent: { padding: 20 },
  miniMapContainer: { width: '100%', height: 180, borderRadius: 12, overflow: 'hidden', marginBottom: 15 },
  miniMap: { width: '100%', height: '100%' },
  mapOverlayButton: { position: 'absolute', bottom: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.6)', flexDirection: 'row', alignItems: 'center', padding: 8, borderRadius: 8 },
  mapOverlayText: { color: '#FFF', fontSize: 12, fontWeight: 'bold', marginLeft: 5 },
  sheetTitle: { fontSize: 22, fontWeight: 'bold', marginBottom: 10 },
  sheetDescription: { fontSize: 15, color: '#555', marginBottom: 20, lineHeight: 22 },
  
  // Admin Widget
  adminContainer: { backgroundColor: '#f8f9fa', padding: 15, borderRadius: 12, borderWidth: 1, borderColor: '#e8eaed' },
  adminTitle: { fontSize: 14, fontWeight: 'bold', marginBottom: 10, color: '#333', textTransform: 'uppercase' },
  statusChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 15 },
  statusChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: '#e8eaed', borderWidth: 1, borderColor: 'transparent' },
  statusChipText: { fontSize: 12, color: '#5f6368', fontWeight: 'bold' },
  adminInput: { backgroundColor: '#FFF', borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 10, height: 80, textAlignVertical: 'top', marginBottom: 15 },
  submitUpdateButton: { backgroundColor: '#333', padding: 12, borderRadius: 8, alignItems: 'center' },
  submitUpdateText: { color: '#FFF', fontWeight: 'bold' },
});
