import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { useApp } from '../../services/AppContext';
import { supabase } from '../../services/supabase';
import { Ionicons } from '@expo/vector-icons';
import { Camera, CameraView } from 'expo-camera';
import * as Linking from 'expo-linking';

export default function AddExpenseScreen() {
  const { room, members, profile, refreshData } = useApp();

  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [payerId, setPayerId] = useState(profile?.id || '');
  const [selectedMembers, setSelectedMembers] = useState<{ [key: string]: boolean }>({});
  const [isUpiPay, setIsUpiPay] = useState(false);
  const [upiId, setUpiId] = useState('');
  const [upiName, setUpiName] = useState('');
  const [loading, setLoading] = useState(false);

  // Camera Scanner Modal
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [scannerVisible, setScannerVisible] = useState(false);
  const [scanned, setScanned] = useState(false);

  // Set default payer and select all members by default
  useEffect(() => {
    if (profile) {
      setPayerId(profile.id);
    }
    if (members && members.length > 0) {
      const initialSelected: { [key: string]: boolean } = {};
      members.forEach((m) => {
        initialSelected[m.id] = true;
      });
      setSelectedMembers(initialSelected);
    }
  }, [members, profile]);

  // Request Camera Permissions
  const startScanner = async () => {
    const { status } = await Camera.requestCameraPermissionsAsync();
    setHasPermission(status === 'granted');
    if (status === 'granted') {
      setScannerVisible(true);
      setScanned(false);
    } else {
      Alert.alert('Permission Denied', 'Camera permission is required to scan QR codes.');
    }
  };

  // Parse UPI URI
  const parseUpiUrl = (url: string) => {
    if (!url.startsWith('upi://pay?')) return null;
    const paramsStr = url.substring(10);
    const params: { [key: string]: string } = {};
    paramsStr.split('&').forEach((part) => {
      const [key, val] = part.split('=');
      if (key && val) {
        params[key] = decodeURIComponent(val);
      }
    });
    return {
      upiId: params['pa'] || '',
      name: params['pn'] || '',
      amount: params['am'] || '',
    };
  };

  // Handle barcode scanned
  const handleBarcodeScanned = ({ data }: { data: string }) => {
    setScanned(true);
    const upiData = parseUpiUrl(data);
    if (upiData) {
      setUpiId(upiData.upiId);
      setUpiName(upiData.name);
      setDescription(upiData.name ? `Paid at ${upiData.name}` : 'Shop Purchase');
      if (upiData.amount) {
        setAmount(upiData.amount);
      }
      setIsUpiPay(true);
      setScannerVisible(false);
      Alert.alert('QR Scanned!', `Ready to pay ${upiData.name || upiData.upiId}`);
    } else {
      Alert.alert('Invalid QR', 'This does not appear to be a valid UPI payment QR code.');
      setScanned(false);
    }
  };

  // Toggle member check
  const toggleMember = (id: string) => {
    setSelectedMembers((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  // Submit Expense
  const handleAddExpense = async () => {
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      Alert.alert('Error', 'Please enter a valid amount.');
      return;
    }
    if (!description.trim()) {
      Alert.alert('Error', 'Please enter a description.');
      return;
    }
    if (!room || !profile) return;

    const checkedIds = Object.keys(selectedMembers).filter((id) => selectedMembers[id]);
    if (checkedIds.length === 0) {
      Alert.alert('Error', 'Please select at least one roommate to split with.');
      return;
    }

    setLoading(true);
    try {
      const splitAmount = amountNum / checkedIds.length;

      // 1. Insert expense
      const { data: expenseData, error: expenseError } = await supabase
        .from('expenses')
        .insert({
          room_id: room.id,
          description: description.trim(),
          amount: amountNum,
          paid_by: payerId,
        })
        .select()
        .single();

      if (expenseError) throw expenseError;

      // 2. Insert splits
      const splitInserts = checkedIds.map((id) => ({
        expense_id: expenseData.id,
        user_id: id,
        amount: splitAmount,
      }));

      const { error: splitError } = await supabase.from('splits').insert(splitInserts);
      if (splitError) throw splitError;

      // 3. Trigger UPI Payment if checked
      if (isUpiPay && upiId) {
        // Omit 'am' parameter to bypass NPCI/GPay intent blocks. The user will type it in GPay.
        const url = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(
          upiName
        )}&cu=INR`;
        const canOpen = await Linking.canOpenURL(url);
        if (canOpen) {
          await Linking.openURL(url);
        } else {
          Alert.alert(
            'UPI App Not Found',
            'Successfully logged in app, but couldn\'t launch UPI app. Please pay manually.'
          );
        }
      } else {
        Alert.alert('Success', 'Expense logged successfully!');
      }

      // Reset state
      setDescription('');
      setAmount('');
      setIsUpiPay(false);
      setUpiId('');
      setUpiName('');
      refreshData();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to log expense.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <View style={styles.header}>
        <Text style={styles.title}>Add Expense</Text>
        <Text style={styles.subTitle}>Log a bill or pay instantly using QR code</Text>
      </View>

      {/* QR scanner button */}
      <TouchableOpacity style={styles.qrButton} onPress={startScanner}>
        <Ionicons name="qr-code-outline" size={24} color="#0F172A" />
        <Text style={styles.qrButtonText}>Scan Shop QR Code</Text>
      </TouchableOpacity>

      <View style={styles.card}>
        {/* Amount input */}
        <Text style={styles.label}>Amount</Text>
        <View style={styles.amountInputRow}>
          <Text style={styles.currencySymbol}>₹</Text>
          <TextInput
            style={styles.amountInput}
            placeholder="0.00"
            placeholderTextColor="#475569"
            keyboardType="numeric"
            value={amount}
            onChangeText={setAmount}
          />
        </View>

        {/* Description input */}
        <Text style={styles.label}>Description</Text>
        <View style={styles.inputContainer}>
          <Ionicons name="create-outline" size={20} color="#64748B" style={styles.inputIcon} />
          <TextInput
            style={styles.input}
            placeholder="e.g. Dinner, Snacks, WiFi bill"
            placeholderTextColor="#64748B"
            value={description}
            onChangeText={setDescription}
          />
        </View>

        {/* Pool Expense Toggle Removed */}

        {/* UPI target details if scanned or entered */}
        {isUpiPay && (
          <View style={styles.upiContainer}>
            <View style={styles.upiHeader}>
              <Ionicons name="logo-yen" size={18} color="#00D2D3" />
              <Text style={styles.upiTitle}>UPI Payment Enabled</Text>
            </View>
            <Text style={styles.upiMeta}>To: {upiName || upiId}</Text>
            <TouchableOpacity style={styles.removeUpi} onPress={() => setIsUpiPay(false)}>
              <Text style={styles.removeUpiText}>Pay Cash/Log Only Instead</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Payer selection */}
        <Text style={styles.label}>Paid By</Text>
        <View style={styles.pickerContainer}>
          {members.map((m) => (
            <TouchableOpacity
              key={m.id}
              style={[styles.pickerItem, payerId === m.id && styles.pickerItemActive]}
              onPress={() => setPayerId(m.id)}
            >
              <Text style={[styles.pickerItemText, payerId === m.id && styles.pickerItemTextActive]}>
                {m.display_name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Split checkboxes */}
        <Text style={styles.label}>Split With</Text>
        <View style={styles.checklist}>
          {members.map((m) => {
            const isChecked = !!selectedMembers[m.id];
            return (
              <TouchableOpacity
                key={m.id}
                style={styles.checkRow}
                onPress={() => toggleMember(m.id)}
              >
                <Text style={styles.checkName}>{m.display_name}</Text>
                <View style={[styles.checkbox, isChecked && styles.checkboxChecked]}>
                  {isChecked && <Ionicons name="checkmark" size={16} color="#0F172A" />}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Submit button */}
        <TouchableOpacity
          style={styles.submitButton}
          onPress={handleAddExpense}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitButtonText}>
              {isUpiPay ? `Pay & Log Expense` : 'Log Expense'}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* QR Scanner Modal */}
      <Modal animationType="slide" transparent={false} visible={scannerVisible}>
        <View style={styles.scannerContainer}>
          {hasPermission && (
            <CameraView
              style={StyleSheet.absoluteFillObject}
              facing="back"
              onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
            />
          )}
          <View style={styles.scannerOverlay}>
            <Text style={styles.scannerGuide}>Align QR code inside the camera view</Text>
            <TouchableOpacity style={styles.closeScanner} onPress={() => setScannerVisible(false)}>
              <Text style={styles.closeScannerText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  },
  header: {
    marginTop: 40,
    marginBottom: 20,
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
  qrButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#00D2D3',
    height: 52,
    borderRadius: 12,
    gap: 8,
    marginBottom: 20,
  },
  qrButtonText: {
    color: '#0F172A',
    fontWeight: '700',
    fontSize: 16,
  },
  card: {
    backgroundColor: '#1E293B',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: '#334155',
    marginBottom: 24,
    paddingVertical: 8,
  },
  currencySymbol: {
    fontSize: 32,
    fontWeight: '700',
    color: '#00D2D3',
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 36,
    fontWeight: '700',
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
    marginBottom: 20,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 14,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 210, 211, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(0, 210, 211, 0.1)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
  },
  toggleTextContainer: {
    flex: 1,
    marginRight: 8,
  },
  toggleTitle: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '600',
  },
  toggleDesc: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  upiContainer: {
    backgroundColor: 'rgba(108, 92, 231, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(108, 92, 231, 0.2)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
  },
  upiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  upiTitle: {
    color: '#00D2D3',
    fontWeight: '700',
    fontSize: 12,
  },
  upiMeta: {
    color: '#F8FAFC',
    fontSize: 13,
  },
  removeUpi: {
    marginTop: 8,
  },
  removeUpiText: {
    color: '#6C5CE7',
    fontSize: 12,
    fontWeight: '600',
  },
  pickerContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 20,
  },
  pickerItem: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  pickerItemActive: {
    borderColor: '#6C5CE7',
    backgroundColor: 'rgba(108, 92, 231, 0.1)',
  },
  pickerItemText: {
    color: '#94A3B8',
    fontSize: 13,
  },
  pickerItemTextActive: {
    color: '#F8FAFC',
    fontWeight: '600',
  },
  checklist: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingVertical: 4,
    marginBottom: 24,
  },
  checkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.03)',
  },
  checkName: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '500',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#334155',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    borderColor: '#00D2D3',
    backgroundColor: '#00D2D3',
  },
  submitButton: {
    backgroundColor: '#6C5CE7',
    height: 52,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  scannerContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  scannerOverlay: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    alignItems: 'center',
    gap: 20,
  },
  scannerGuide: {
    color: '#fff',
    fontSize: 14,
    textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  closeScanner: {
    backgroundColor: '#FF6B6B',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  closeScannerText: {
    color: '#fff',
    fontWeight: '700',
  },
});
