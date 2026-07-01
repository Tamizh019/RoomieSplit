import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Clipboard,
  Switch,
} from 'react-native';
import { useApp } from '../../services/AppContext';
import { supabase } from '../../services/supabase';
import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';

export default function SettingsScreen() {
  const {
    profile,
    room,
    members,
    biometricsEnabled,
    setBiometricsEnabled,
    exitRoom,
    signOut,
    refreshData,
  } = useApp();

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [upiId, setUpiId] = useState(profile?.upi_id || '');
  const [loading, setLoading] = useState(false);

  const copyRoomCode = () => {
    if (room?.code) {
      Clipboard.setString(room.code);
      Alert.alert('Copied!', 'Room join code copied to clipboard.');
    }
  };

  const handleUpdateProfile = async () => {
    if (!displayName.trim() || !upiId.trim()) {
      Alert.alert('Error', 'Display Name and UPI ID cannot be empty.');
      return;
    }
    if (!upiId.includes('@')) {
      Alert.alert('Error', 'Please enter a valid UPI ID (e.g. name@bank).');
      return;
    }
    if (!profile) return;

    setLoading(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          display_name: displayName.trim(),
          upi_id: upiId.trim(),
        })
        .eq('id', profile.id);

      if (error) throw error;

      await refreshData();
      Alert.alert('Success', 'Profile updated successfully!');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to update profile.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleBiometrics = async (value: boolean) => {
    if (value) {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();

      if (!hasHardware) {
        Alert.alert('Not Supported', 'This device does not support biometric authentication.');
        return;
      }
      if (!isEnrolled) {
        Alert.alert(
          'No Biometrics Enrolled',
          'Please set up Fingerprint or Face ID on your device first.'
        );
        return;
      }
    }
    await setBiometricsEnabled(value);
  };

  const isOwner = room?.owner_id === profile?.id;

  const handleResetLedger = async () => {
    if (!room) return;
    Alert.alert(
      'Reset Ledger?',
      'Are you sure you want to delete all transactions and reset roommate balances to zero? This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset Ledger',
          style: 'destructive',
          onPress: async () => {
            setLoading(true);
            try {
              const { error } = await supabase
                .from('expenses')
                .delete()
                .eq('room_id', room.id);

              if (error) throw error;
              await refreshData();
              Alert.alert('Success', 'Ledger reset successfully. Balances are now zero!');
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Failed to reset room ledger.');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleDeleteRoom = async () => {
    if (!room) return;
    Alert.alert(
      'Delete Room completely?',
      'This will delete the room, remove all roommates, and wipe all transactions forever. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Room',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Final Confirmation',
              'Are you absolutely sure? Tap Delete to wipe the room permanently.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: async () => {
                    setLoading(true);
                    try {
                      const { error } = await supabase
                        .from('rooms')
                        .delete()
                        .eq('id', room.id);

                      if (error) throw error;

                      await exitRoom();
                      await refreshData();
                      Alert.alert('Success', 'Room has been deleted.');
                    } catch (e: any) {
                      Alert.alert('Error', e.message || 'Failed to delete room.');
                    } finally {
                      setLoading(false);
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <View style={styles.header}>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.subTitle}>Manage your profile, preferences, and rooms</Text>
      </View>

      {/* Room Details Card */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Room Details</Text>
        <View style={styles.roomInfoRow}>
          <View>
            <Text style={styles.infoLabel}>Room Name</Text>
            <Text style={styles.infoValue}>{room?.name || 'No Room'}</Text>
          </View>
          {room?.code && (
            <TouchableOpacity style={styles.codeBadge} onPress={copyRoomCode}>
              <Text style={styles.codeText}>{room.code}</Text>
              <Ionicons name="copy-outline" size={14} color="#00D2D3" />
            </TouchableOpacity>
          )}
        </View>

        <Text style={styles.roommatesLabel}>Roommates ({members.length})</Text>
        <View style={styles.roommatesList}>
          {members.map((m) => (
            <View key={m.id} style={styles.roommateRow}>
              <Ionicons name="person-circle-outline" size={24} color="#64748B" />
              <View>
                <Text style={styles.roommateName}>
                  {m.display_name} {m.id === profile?.id && '(You)'}
                </Text>
                <Text style={styles.roommateUpi}>{m.upi_id}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Exit Room Button */}
        <TouchableOpacity style={styles.exitRoomBtn} onPress={exitRoom}>
          <Ionicons name="exit-outline" size={18} color="#00D2D3" />
          <Text style={styles.exitRoomBtnText}>Switch / Exit Room</Text>
        </TouchableOpacity>
      </View>

      {/* App Preferences Card */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Preferences</Text>
        <View style={styles.preferenceRow}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={styles.preferenceTitle}>Biometric App Lock</Text>
            <Text style={styles.preferenceSubtitle}>
              Require fingerprint or passcode on startup.
            </Text>
          </View>
          <Switch
            value={biometricsEnabled}
            onValueChange={handleToggleBiometrics}
            trackColor={{ false: '#334155', true: '#00D2D3' }}
            thumbColor={biometricsEnabled ? '#0F172A' : '#94A3B8'}
          />
        </View>
      </View>

      {/* Edit Profile Card */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Edit Profile</Text>

        <Text style={styles.label}>Display Name</Text>
        <View style={styles.inputContainer}>
          <Ionicons name="person-outline" size={20} color="#64748B" style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder="e.g. Rahul Sharma"
            placeholderTextColor="#64748B"
            value={displayName}
            onChangeText={setDisplayName}
          />
        </View>

        <Text style={styles.label}>UPI ID (For Payments)</Text>
        <View style={styles.inputContainer}>
          <Ionicons name="card-outline" size={20} color="#64748B" style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder="e.g. rahul@okaxis"
            placeholderTextColor="#64748B"
            value={upiId}
            onChangeText={setUpiId}
            autoCapitalize="none"
          />
        </View>

        <TouchableOpacity
          style={styles.updateButton}
          onPress={handleUpdateProfile}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.updateButtonText}>Save Profile</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Owner Tools Card */}
      {isOwner && room && (
        <View style={[styles.card, styles.ownerCard]}>
          <Text style={styles.sectionTitle}>Owner Administration Tools</Text>
          <Text style={styles.ownerCardDesc}>
            You created this room. Use these controls to reset balances or delete the room.
          </Text>

          <View style={{ gap: 12 }}>
            <TouchableOpacity style={styles.resetBtn} onPress={handleResetLedger} disabled={loading}>
              <Ionicons name="refresh-circle-outline" size={20} color="#FF8A8A" />
              <Text style={styles.resetBtnText}>Reset Room Ledger</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.deleteRoomBtn} onPress={handleDeleteRoom} disabled={loading}>
              <Ionicons name="trash-outline" size={18} color="#fff" />
              <Text style={styles.deleteRoomBtnText}>Delete Room Permanently</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Logout button */}
      <TouchableOpacity style={styles.logoutButton} onPress={signOut}>
        <Ionicons name="log-out-outline" size={20} color="#FF6B6B" />
        <Text style={styles.logoutButtonText}>Sign Out of App</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  contentContainer: {
    padding: 20,
    paddingBottom: 40,
    gap: 20,
  },
  header: {
    marginTop: 40,
    marginBottom: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#F8FAFC',
  },
  subTitle: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 4,
  },
  card: {
    backgroundColor: '#1E293B',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 16,
  },
  roomInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
    paddingBottom: 16,
  },
  infoLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  infoValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#F8FAFC',
    marginTop: 4,
  },
  codeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 210, 211, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0, 210, 211, 0.2)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 6,
  },
  codeText: {
    color: '#00D2D3',
    fontWeight: '700',
    fontSize: 14,
  },
  roommatesLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
    marginBottom: 10,
  },
  roommatesList: {
    gap: 12,
    marginBottom: 20,
  },
  roommateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
  roommateName: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '600',
  },
  roommateUpi: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  exitRoomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0, 210, 211, 0.2)',
    borderRadius: 12,
    height: 48,
    gap: 8,
  },
  exitRoomBtnText: {
    color: '#00D2D3',
    fontWeight: '700',
    fontSize: 14,
  },
  preferenceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  preferenceTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#F8FAFC',
  },
  preferenceSubtitle: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
    lineHeight: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
    height: 48,
    marginBottom: 16,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 14,
  },
  updateButton: {
    backgroundColor: '#6C5CE7',
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  updateButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.1)',
    height: 48,
    borderRadius: 12,
    gap: 8,
  },
  logoutButtonText: {
    color: '#FF6B6B',
    fontWeight: '700',
    fontSize: 14,
  },
  ownerCard: {
    borderColor: '#FF6B6B',
    borderWidth: 1,
  },
  ownerCardDesc: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 16,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 107, 0.3)',
    borderRadius: 12,
    height: 48,
    gap: 8,
  },
  resetBtnText: {
    color: '#FF8A8A',
    fontWeight: '700',
    fontSize: 14,
  },
  deleteRoomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF6B6B',
    borderRadius: 12,
    height: 48,
    gap: 8,
  },
  deleteRoomBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
});
