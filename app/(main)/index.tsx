import React, { useEffect, useState, useRef, useMemo } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, ActivityIndicator, Alert, Linking, Platform, TextInput } from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../components/AuthProvider';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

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

export default function Home() {
  const { user, profile } = useAuth();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);

  const [upvotes, setUpvotes] = useState(0);
  const [hasVoted, setHasVoted] = useState(false);
  const [adminStatus, setAdminStatus] = useState('Pending');
  const [adminComment, setAdminComment] = useState('');
  const [updating, setUpdating] = useState(false);
  
  const bottomSheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['25%', '50%', '80%'], []);

  useEffect(() => {
    fetchIssues();

    // Subscribe to realtime updates
    const channel = supabase
      .channel('public:issues')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'issues' }, (payload) => {
        fetchIssues(); // Refresh on any change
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

      if (error) {
        throw error;
      }

      setIssues(data || []);
    } catch (error: any) {
      console.log('Error fetching issues: ', error);
      Alert.alert('Error', 'Failed to fetch issues');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkerPress = (issue: Issue) => {
    setSelectedIssue(issue);
    setAdminStatus(issue.status);
    setAdminComment('');
    bottomSheetRef.current?.expand();
  };

  useEffect(() => {
    if (!selectedIssue) return;

    fetchVotes(selectedIssue.id);

    const voteChannel = supabase
      .channel(`public:issue_votes:${selectedIssue.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'issue_votes', filter: `issue_id=eq.${selectedIssue.id}` }, () => {
        fetchVotes(selectedIssue.id);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(voteChannel);
    };
  }, [selectedIssue]);

  const fetchVotes = async (issueId: string) => {
    try {
      const { count } = await supabase
        .from('issue_votes')
        .select('*', { count: 'exact', head: true })
        .eq('issue_id', issueId);
      setUpvotes(count || 0);

      if (user) {
        const { data } = await supabase
          .from('issue_votes')
          .select('*')
          .eq('issue_id', issueId)
          .eq('user_id', user.id)
          .single();
        setHasVoted(!!data);
      }
    } catch (error) {
      console.log('Error fetching votes', error);
    }
  };

  const toggleVote = async () => {
    if (!selectedIssue || !user) return;
    try {
      if (hasVoted) {
        await supabase.from('issue_votes').delete().eq('issue_id', selectedIssue.id).eq('user_id', user.id);
        setHasVoted(false);
        setUpvotes(prev => prev - 1);
      } else {
        await supabase.from('issue_votes').insert({ issue_id: selectedIssue.id, user_id: user.id });
        setHasVoted(true);
        setUpvotes(prev => prev + 1);
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to toggle vote');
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
      fetchIssues(); // Refresh the map seamlessly
    } catch (e) {
      Alert.alert('Error', 'Failed to update status');
    } finally {
      setUpdating(false);
    }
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

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        provider={PROVIDER_DEFAULT}
        initialRegion={{
          latitude: issues.length > 0 ? issues[0].latitude : 40.7128,
          longitude: issues.length > 0 ? issues[0].longitude : -74.0060,
          latitudeDelta: 0.1,
          longitudeDelta: 0.1,
        }}
      >
        {issues.map((issue) => (
          <Marker
            key={issue.id}
            coordinate={{ latitude: issue.latitude, longitude: issue.longitude }}
            onPress={() => handleMarkerPress(issue)}
          >
            <View style={styles.customMarkerContainer}>
              <View style={[
                styles.customMarkerBubble, 
                issue.status === 'Resolved' ? styles.customMarkerResolved : styles.customMarkerPending
              ]}>
                {issue.image_url ? (
                  <Image source={{ uri: issue.image_url }} style={styles.customMarkerImage} />
                ) : (
                  <Ionicons name="alert-circle" size={24} color={issue.status === 'Resolved' ? '#1e8e3e' : '#d93025'} />
                )}
              </View>
              <View style={[
                styles.customMarkerPointer, 
                issue.status === 'Resolved' ? styles.pointerResolved : styles.pointerPending
              ]} />
            </View>
          </Marker>
        ))}
      </MapView>

      {/* Profile / Sign Out overlay btn */}
      <View style={styles.headerControls}>
        {profile?.is_admin && (
          <View style={styles.adminBadge}>
            <Text style={styles.adminBadgeText}>ADMIN</Text>
          </View>
        )}
        <TouchableOpacity style={styles.iconButton} onPress={() => supabase.auth.signOut()}>
           <Ionicons name="log-out-outline" size={24} color="#333" />
        </TouchableOpacity>
      </View>

      {/* Bottom Sheet for Issue Details */}
      <BottomSheet
        ref={bottomSheetRef}
        index={-1} // Hidden initially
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
              <Image source={{ uri: selectedIssue.image_url }} style={styles.sheetImage} />
              
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>{selectedIssue.title}</Text>
                <View style={[styles.statusBadge, { backgroundColor: selectedIssue.status === 'Resolved' ? '#e6f4ea' : '#ffebee' }]}>
                  <Text style={[styles.statusText, { color: selectedIssue.status === 'Resolved' ? '#1e8e3e' : '#d93025' }]}>
                    {selectedIssue.status}
                  </Text>
                </View>
              </View>
              
              <Text style={styles.sheetDate}>
                Reported: {new Date(selectedIssue.created_at).toLocaleDateString()}
              </Text>

              <Text style={styles.sheetDescription}>{selectedIssue.description}</Text>

              <View style={styles.actionRow}>
                <TouchableOpacity style={[styles.voteButton, hasVoted && styles.voteButtonActive]} onPress={toggleVote}>
                  <Ionicons name={hasVoted ? "heart" : "heart-outline"} size={22} color={hasVoted ? "#d93025" : "#666"} />
                  <Text style={[styles.voteText, hasVoted && styles.voteTextActive]}>{upvotes} {upvotes === 1 ? 'Vote' : 'Votes'}</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.navigateButton} onPress={openInMaps}>
                  <Ionicons name="navigate" size={18} color="#FFF" style={{marginRight: 6}} />
                  <Text style={styles.navigateButtonText}>Navigate</Text>
                </TouchableOpacity>
              </View>

              {profile?.is_admin && (
                <View style={styles.adminContainer}>
                  <Text style={styles.adminTitle}>Admin Controls</Text>
                  <View style={styles.statusChipsRow}>
                    {['Pending', 'In Progress', 'Resolved', 'Rejected'].map(status => (
                      <TouchableOpacity
                        key={status}
                        style={[styles.statusChip, adminStatus === status && styles.statusChipActive]}
                        onPress={() => setAdminStatus(status)}
                      >
                        <Text style={[styles.statusChipText, adminStatus === status && styles.statusChipTextActive]}>{status}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput 
                    style={styles.adminInput}
                    placeholder="Admin comment (optional)..."
                    value={adminComment}
                    onChangeText={setAdminComment}
                    multiline
                  />
                  <TouchableOpacity 
                    style={[styles.submitUpdateButton, updating && styles.submitUpdateButtonDisabled]} 
                    onPress={submitUpdate}
                    disabled={updating}
                  >
                    <Text style={styles.submitUpdateText}>{updating ? 'Updating...' : 'Update Status'}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </>
          ) : (
            <Text style={styles.emptyText}>Select an issue on the map to view details.</Text>
          )}
        </BottomSheetScrollView>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  map: { width: '100%', height: '100%' },
  headerControls: {
    position: 'absolute',
    top: 50,
    right: 20,
    backgroundColor: '#FFF',
    padding: 10,
    borderRadius: 30,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  adminBadge: {
    backgroundColor: '#1e8e3e',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  adminBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  iconButton: {},
  // Bottom Sheet
  sheetBackground: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 10,
  },
  sheetContent: {
    padding: 20,
  },
  sheetImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    marginBottom: 15,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  sheetTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  statusText: {
    fontWeight: 'bold',
    fontSize: 12,
  },
  sheetDate: {
    fontSize: 12,
    color: '#666',
    marginBottom: 15,
  },
  sheetDescription: {
    fontSize: 16,
    lineHeight: 24,
    color: '#333',
    marginBottom: 30,
  },
  navigateButton: {
    flexDirection: 'row',
    backgroundColor: '#007BFF',
    padding: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navigateButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 20,
    color: '#888',
  },
  // Social UI
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 30,
  },
  voteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f3f4',
    padding: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  voteButtonActive: {
    backgroundColor: '#fce8e6',
  },
  voteText: {
    marginLeft: 6,
    fontSize: 15,
    fontWeight: 'bold',
    color: '#666',
  },
  voteTextActive: {
    color: '#d93025',
  },
  // Admin UI
  adminContainer: {
    padding: 15,
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e8eaed',
    marginBottom: 40,
  },
  adminTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#333',
    textTransform: 'uppercase',
  },
  statusChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 15,
  },
  statusChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#e8eaed',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  statusChipActive: {
    backgroundColor: '#e6f4ea',
    borderColor: '#1e8e3e',
  },
  statusChipText: {
    fontSize: 12,
    color: '#5f6368',
    fontWeight: 'bold',
  },
  statusChipTextActive: {
    color: '#1e8e3e',
  },
  adminInput: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 10,
    height: 80,
    textAlignVertical: 'top',
    marginBottom: 15,
  },
  submitUpdateButton: {
    backgroundColor: '#333',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  submitUpdateButtonDisabled: {
    backgroundColor: '#999',
  },
  submitUpdateText: {
    color: '#FFF',
    fontWeight: 'bold',
  },
  // Custom Marker
  customMarkerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  customMarkerBubble: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#FFF',
    padding: 2,
    borderWidth: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  customMarkerImage: {
    width: '100%',
    height: '100%',
    borderRadius: 6,
  },
  customMarkerPending: {
    borderColor: '#d93025',
  },
  customMarkerResolved: {
    borderColor: '#1e8e3e',
  },
  customMarkerPointer: {
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid',
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    transform: [{ rotate: '180deg' }],
  },
  pointerPending: {
    borderBottomColor: '#d93025',
  },
  pointerResolved: {
    borderBottomColor: '#1e8e3e',
  }
});
