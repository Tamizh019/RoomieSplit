import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import { supabase } from '../services/supabase';
import { useApp } from '../services/AppContext';
import { Ionicons } from '@expo/vector-icons';

export default function RoomSetupScreen() {
  const { profile, userRooms, selectRoom, refreshData } = useApp();

  const [roomName, setRoomName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Profile onboarding state (for Google login first-time users)
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editUpiId, setEditUpiId] = useState('');

  useEffect(() => {
    if (profile) {
      setEditDisplayName(profile.display_name || '');
      setEditUpiId(profile.upi_id || '');
    }
  }, [profile]);

  const generateRoomCode = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  };

  const handleSaveProfile = async () => {
    if (!editDisplayName.trim() || !editUpiId.trim()) {
      setErrorMsg('Both Display Name and UPI ID are required.');
      return;
    }
    if (!editUpiId.includes('@')) {
      setErrorMsg('Please enter a valid UPI ID (e.g. name@bank).');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const user = (await supabase.auth.getUser()).data.user;
      if (!user) throw new Error('User session not found.');

      // Update profile in DB
      const { error } = await supabase
        .from('profiles')
        .update({
          display_name: editDisplayName.trim(),
          upi_id: editUpiId.trim(),
        })
        .eq('id', user.id);

      if (error) throw error;

      await refreshData();
      Alert.alert('Success', 'Profile completed! You can now access your rooms.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to complete profile.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRoom = async () => {
    if (!roomName.trim()) {
      setErrorMsg('Please enter a room name.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);

    try {
      const user = (await supabase.auth.getUser()).data.user;
      if (!user) throw new Error('User session not found.');

      const code = generateRoomCode();

      // 1. Insert room
      const { data: newRoom, error: roomError } = await supabase
        .from('rooms')
        .insert({
          name: roomName.trim(),
          code: code,
          owner_id: user.id,
        })
        .select()
        .single();

      if (roomError) throw roomError;

      // 2. Add creator to room_members
      const { error: memberError } = await supabase
        .from('room_members')
        .insert({
          room_id: newRoom.id,
          user_id: user.id,
        });

      if (memberError) throw memberError;

      await refreshData();
      Alert.alert('Success', `Room "${roomName}" created! Share code: ${code}`);
      setRoomName('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create room.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async () => {
    const formattedCode = roomCode.trim().toUpperCase();
    if (!formattedCode) {
      setErrorMsg('Please enter a room code.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);

    try {
      const user = (await supabase.auth.getUser()).data.user;
      if (!user) throw new Error('User session not found.');

      // 1. Fetch room by code
      const { data: room, error: fetchError } = await supabase
        .from('rooms')
        .select('id, name')
        .eq('code', formattedCode)
        .maybeSingle();

      if (fetchError) throw fetchError;
      if (!room) {
        setErrorMsg('Invalid room code. Please check and try again.');
        return;
      }

      // 2. Check if already a member
      const { data: existingMember, error: memberCheckError } = await supabase
        .from('room_members')
        .select('*')
        .eq('room_id', room.id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (memberCheckError) throw memberCheckError;
      if (existingMember) {
        Alert.alert('Info', `You are already a member of "${room.name}". Loading...`);
        await selectRoom(room.id);
        return;
      }

      // 3. Insert into room_members
      const { error: joinError } = await supabase
        .from('room_members')
        .insert({
          room_id: room.id,
          user_id: user.id,
        });

      if (joinError) throw joinError;

      await refreshData();
      Alert.alert('Joined!', `You have joined "${room.name}".`);
      setRoomCode('');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to join room.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  const isProfileIncomplete = false; // UPI ID is now optional during onboarding

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Ionicons name="log-out-outline" size={20} color="#94A3B8" />
        <Text style={styles.logoutText}>Log Out</Text>
      </TouchableOpacity>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.headerContainer}>
          <Text style={styles.logoText}>Setup <Text style={styles.logoAccent}>Rooms</Text></Text>
          <Text style={styles.tagline}>
            {isProfileIncomplete
              ? 'Complete your profile details to get started.'
              : 'Create, join, or select an existing roommate ledger.'}
          </Text>
        </View>

        {errorMsg && (
          <View style={styles.errorContainer}>
            <Ionicons name="alert-circle-outline" size={20} color="#FF6B6B" />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        {isProfileIncomplete ? (
          /* Google Signup First-Time Onboarding Form */
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Complete Your Profile</Text>
            <Text style={styles.cardDesc}>
              To participate in room splits and receive payments, set up your details first.
            </Text>

            <Text style={styles.label}>Display Name</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="person-outline" size={20} color="#888" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="e.g. Rahul Sharma"
                placeholderTextColor="#666"
                value={editDisplayName}
                onChangeText={setEditDisplayName}
                autoCapitalize="words"
              />
            </View>

            <Text style={styles.label}>UPI ID (For Settling Debts)</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="card-outline" size={20} color="#888" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="e.g. rahul@okaxis"
                placeholderTextColor="#666"
                value={editUpiId}
                onChangeText={setEditUpiId}
                autoCapitalize="none"
              />
            </View>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleSaveProfile}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>Complete Profile</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          /* Regular Setup Hub */
          <View style={{ gap: 20 }}>
            {/* My Rooms List */}
            {userRooms.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>My Rooms</Text>
                <Text style={styles.cardDesc}>Select a room to enter your ledger:</Text>
                <View style={styles.roomList}>
                  {userRooms.map((r) => (
                    <TouchableOpacity
                      key={r.id}
                      style={styles.roomItem}
                      onPress={() => selectRoom(r.id)}
                    >
                      <View>
                        <Text style={styles.roomItemName}>{r.name}</Text>
                        <Text style={styles.roomItemCode}>Code: {r.code}</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={20} color="#00D2D3" />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Create Room */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Create a New Room</Text>
              <Text style={styles.cardDesc}>For flat owners. Choose a room name and share the code.</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="home-outline" size={20} color="#888" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Flat 402, Green Meadows"
                  placeholderTextColor="#666"
                  value={roomName}
                  onChangeText={setRoomName}
                />
              </View>
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={handleCreateRoom}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>Create Room</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Join Room */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Join Existing Room</Text>
              <Text style={styles.cardDesc}>Enter the 6-character room code shared by your roommate.</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="key-outline" size={20} color="#888" style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="e.g. F402AB"
                  placeholderTextColor="#666"
                  value={roomCode}
                  onChangeText={setRoomCode}
                  autoCapitalize="characters"
                  maxLength={6}
                />
              </View>
              <TouchableOpacity
                style={[styles.primaryButton, styles.secondaryColor]}
                onPress={handleJoinRoom}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>Join Room</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  scrollContent: {
    padding: 24,
    paddingTop: 80,
    paddingBottom: 40,
    gap: 20,
  },
  logoutButton: {
    position: 'absolute',
    top: 50,
    right: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.05)',
    zIndex: 10,
  },
  logoutText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '500',
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 10,
  },
  logoText: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#F8FAFC',
  },
  logoAccent: {
    color: '#00D2D3',
  },
  tagline: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 4,
    textAlign: 'center',
    lineHeight: 18,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.2)',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
    marginLeft: 8,
    flex: 1,
  },
  card: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#F8FAFC',
    marginBottom: 4,
  },
  cardDesc: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 14,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
    marginTop: 10,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 16,
    height: 48,
    marginBottom: 12,
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 14,
  },
  primaryButton: {
    backgroundColor: '#6C5CE7',
    borderRadius: 12,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  secondaryColor: {
    backgroundColor: '#00D2D3',
  },
  buttonText: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
  },
  roomList: {
    gap: 12,
    marginTop: 6,
  },
  roomItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  roomItemName: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '600',
  },
  roomItemCode: {
    color: '#00D2D3',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
});
