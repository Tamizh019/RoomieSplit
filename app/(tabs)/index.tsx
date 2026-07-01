import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Clipboard,
  Alert,
  Modal,
  TextInput,
  Linking,
} from 'react-native';
import { useApp } from '../../services/AppContext';
import { useRouter } from 'expo-router';
import { scheduleDebtReminders } from '../../services/NotificationService';
import { supabase } from '../../services/supabase';
import { Ionicons } from '@expo/vector-icons';

interface MemberBalance {
  id: string;
  display_name: string;
  upi_id: string;
  net: number;
}

interface SettlementInstruction {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  toUpi: string;
  amount: number;
}

export default function DashboardScreen() {
  const { room, members, profile, refreshData } = useApp();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [splits, setSplits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Settle up modal and router

  // Settlement Log Modal State
  const [settleModalVisible, setSettleModalVisible] = useState(false);
  const [activeInstruction, setActiveInstruction] = useState<SettlementInstruction | null>(null);

  const fetchTransactions = async () => {
    if (!room) return;
    try {
      // 1. Fetch expenses
      const { data: expData, error: expError } = await supabase
        .from('expenses')
        .select(`
          id,
          description,
          amount,
          paid_by,
          created_at,
          profiles:paid_by (display_name)
        `)
        .eq('room_id', room.id)
        .order('created_at', { ascending: false });

      if (expError) throw expError;
      setExpenses(expData || []);

      if (expData && expData.length > 0) {
        const expIds = expData.map((e) => e.id);
        // 2. Fetch splits for these expenses
        const { data: splitData, error: splitError } = await supabase
          .from('splits')
          .select('*')
          .in('expense_id', expIds);

        if (splitError) throw splitError;
        setSplits(splitData || []);
      } else {
        setSplits([]);
      }
    } catch (e) {
      console.error('Error fetching transactions:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();

    // Set up Realtime subscriptions
    if (!room) return;
    const expenseSubscription = supabase
      .channel('room-expenses-changes')
      .on(
        'postgres_changes',
        { event: '*', filter: `room_id=eq.${room.id}`, schema: 'public', table: 'expenses' },
        () => {
          fetchTransactions();
          refreshData();
        }
      )
      .subscribe();

    return () => {
      expenseSubscription.unsubscribe();
    };
  }, [room]);

  // Copy Room Code to clipboard
  const copyRoomCode = () => {
    if (room?.code) {
      Clipboard.setString(room.code);
      Alert.alert('Copied!', 'Room join code copied to clipboard.');
    }
  };

  // Math calculations
  const memberBalances: MemberBalance[] = members.map((m) => {
    const paid = expenses
      .filter((e) => e.paid_by === m.id)
      .reduce((sum, e) => sum + Number(e.amount), 0);

    const owed = splits
      .filter((s) => s.user_id === m.id)
      .reduce((sum, s) => sum + Number(s.amount), 0);

    return {
      id: m.id,
      display_name: m.display_name,
      upi_id: m.upi_id,
      net: paid - owed,
    };
  });

  // Automatically schedule 12-hour debt notifications when ledger changes
  useEffect(() => {
    if (profile && room && memberBalances.length > 0) {
      const myBalance = memberBalances.find((mb) => mb.id === profile.id)?.net || 0;
      const totalOwedAmount = myBalance < 0 ? Math.abs(myBalance) : 0;
      scheduleDebtReminders(totalOwedAmount);
    }
  }, [expenses, splits, profile, room]);

  // Calculate settlement recommendations
  const calculateSettlements = (balances: MemberBalance[]): SettlementInstruction[] => {
    const debtors = balances
      .filter((b) => b.net < -0.01)
      .map((b) => ({ ...b, net: Math.abs(b.net) }));
    const creditors = balances.filter((b) => b.net > 0.01).map((b) => ({ ...b }));

    debtors.sort((a, b) => b.net - a.net);
    creditors.sort((a, b) => b.net - a.net);

    const instructions: SettlementInstruction[] = [];
    let d = 0;
    let c = 0;

    while (d < debtors.length && c < creditors.length) {
      const debtor = debtors[d];
      const creditor = creditors[c];

      const amount = Math.min(debtor.net, creditor.net);
      if (amount > 0.01) {
        instructions.push({
          fromId: debtor.id,
          fromName: debtor.display_name,
          toId: creditor.id,
          toName: creditor.display_name,
          toUpi: creditor.upi_id,
          amount: Math.round(amount * 100) / 100,
        });
      }

      debtor.net -= amount;
      creditor.net -= amount;

      if (debtor.net < 0.01) d++;
      if (creditor.net < 0.01) c++;
    }

    return instructions;
  };

  const settlements = calculateSettlements(memberBalances);

  const router = useRouter();

  // Launch UPI link
  const handleLaunchUpi = (inst: SettlementInstruction) => {
    // Omit 'am' parameter to bypass NPCI/GPay intent block for P2P transactions.
    // The user will type the amount inside GPay/PhonePe directly.
    const url = `upi://pay?pa=${inst.toUpi}&pn=${encodeURIComponent(
      inst.toName
    )}&cu=INR`;
    Linking.canOpenURL(url)
      .then((supported) => {
        if (supported) {
          Linking.openURL(url);
          // Show settle confirmation dialog
          setActiveInstruction(inst);
          setSettleModalVisible(true);
        } else {
          Alert.alert(
            'UPI App Not Found',
            `Could not launch payment app. Please copy UPI ID: ${inst.toUpi} and pay manually.`
          );
          // Still show confirm dialog so they can log it
          setActiveInstruction(inst);
          setSettleModalVisible(true);
        }
      })
      .catch((err) => console.error('An error occurred opening UPI link:', err));
  };

  // Log Settlement after paying
  const logSettlement = async () => {
    if (!activeInstruction || !room) return;
    try {
      // 1. Log expense: "Settlement: A to B"
      const { data: exp, error: expError } = await supabase
        .from('expenses')
        .insert({
          room_id: room.id,
          description: `Settlement: ${activeInstruction.fromName} ➔ ${activeInstruction.toName}`,
          amount: activeInstruction.amount,
          paid_by: activeInstruction.fromId, // From paid
        })
        .select()
        .single();

      if (expError) throw expError;

      // 2. Add split: to represents who receives it (takes back credit)
      const { error: splitError } = await supabase.from('splits').insert({
        expense_id: exp.id,
        user_id: activeInstruction.toId, // To owes the settlement back (reduces their net credit)
        amount: activeInstruction.amount,
      });

      if (splitError) throw splitError;

      setSettleModalVisible(false);
      Alert.alert('Logged!', 'Settlement transaction saved.');
      fetchTransactions();
      refreshData();
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to log settlement.');
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#00D2D3" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header section */}
      <View style={styles.header}>
        <View>
          <Text style={styles.roomLabel}>Active Room</Text>
          <Text style={styles.roomName}>{room?.name}</Text>
        </View>
        <TouchableOpacity style={styles.codeBadge} onPress={copyRoomCode}>
          <Text style={styles.codeText}>{room?.code}</Text>
          <Ionicons name="copy-outline" size={14} color="#00D2D3" />
        </TouchableOpacity>
      </View>

      {/* UPI Warning Banner if user hasn't added a UPI ID */}
      {!profile?.upi_id && (
        <TouchableOpacity
          style={styles.warningBanner}
          onPress={() => router.push('/(tabs)/settings' as any)}
        >
          <Ionicons name="warning-outline" size={20} color="#0F172A" style={{ marginRight: 2 }} />
          <Text style={styles.warningBannerText}>
            Please set your UPI ID in Settings so roommates can pay you back!
          </Text>
          <Ionicons name="chevron-forward-outline" size={16} color="#0F172A" />
        </TouchableOpacity>
      )}

      {/* Roommate Balances */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Roommate Balances</Text>
        <View style={styles.balanceList}>
          {memberBalances.map((mb) => {
            const isOwed = mb.net >= 0;
            return (
              <View key={mb.id} style={styles.balanceRow}>
                <View style={styles.memberInfo}>
                  <Text style={styles.memberName}>{mb.display_name}</Text>
                  {mb.id === profile?.id && <Text style={styles.youBadge}>You</Text>}
                </View>
                <View style={styles.balanceInfo}>
                  <Text style={[styles.balanceVal, isOwed ? styles.owedText : styles.owesText]}>
                    {isOwed ? `+₹${mb.net.toFixed(2)}` : `-₹${Math.abs(mb.net).toFixed(2)}`}
                  </Text>
                  <Text style={styles.balanceSub}>
                    {isOwed ? 'gets back' : 'owes'}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {/* Settlement Directions */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Settle Up Directions</Text>
        {settlements.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="checkmark-circle-outline" size={32} color="#1DD1A1" />
            <Text style={styles.emptyText}>All settled up! No debts in the room.</Text>
          </View>
        ) : (
          <View style={styles.settleList}>
            {settlements.map((s, idx) => {
              const isPayerMe = s.fromId === profile?.id;
              const nags = [
                "Leftovers in fridge are at risk! 🍕",
                "Did you lose your wallet? 👀",
                "Roommate patience: 5% remaining. 🚨",
                "Karma is watching you... 🌟",
                "Dodging roommate mode: active. 🏃",
                "Wallet is crying tears of split. 😢",
                "Save your shoes, settle now! 👟",
                "Eviction warning is in drafts! 📝",
                "No, money doesn't grow on trees! 💵",
                "Settle now and sleep peacefully! 😴"
              ];
              const funnyNag = nags[idx % nags.length];

              return (
                <View key={idx} style={styles.settleRow}>
                  <View style={styles.settleInfo}>
                    <Text style={styles.settleText}>
                      <Text style={styles.settleHighlight}>{s.fromName}</Text> owes{' '}
                      <Text style={styles.settleHighlight}>{s.toName}</Text>
                    </Text>
                    <Text style={styles.settleVal}>₹{s.amount.toFixed(2)}</Text>
                    <Text style={styles.nagText}>"{funnyNag}"</Text>
                  </View>
                  {isPayerMe ? (
                    <TouchableOpacity style={styles.settleBtn} onPress={() => handleLaunchUpi(s)}>
                      <Text style={styles.settleBtnText}>UPI Pay</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={styles.nagBtn}
                      onPress={() => Alert.alert('Nagged!', `You sent a playful passive-aggressive nudge to ${s.fromName}! 🔔`)}
                    >
                      <Text style={styles.nagBtnText}>Nag 📣</Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Recent Ledger Transactions */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Recent Transactions</Text>
        {expenses.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="receipt-outline" size={32} color="#475569" />
            <Text style={styles.emptyText}>No expenses logged yet.</Text>
          </View>
        ) : (
          <View style={styles.ledgerList}>
            {expenses.slice(0, 10).map((e) => {
              const badgeType = 'DIRECT';

              return (
                <View key={e.id} style={styles.ledgerRow}>
                  <View style={styles.ledgerInfo}>
                    <Text style={styles.ledgerDesc} numberOfLines={1}>
                      {e.description}
                    </Text>
                    <Text style={styles.ledgerMeta}>
                      Paid by {e.profiles?.display_name || 'Deleted'}
                    </Text>
                  </View>
                  <View style={styles.ledgerAmountSection}>
                    <Text style={styles.ledgerAmount}>₹{Number(e.amount).toFixed(2)}</Text>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>SPLIT</Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Deposit Modal Removed */}

      {/* Settle Up Confirmation Modal */}
      <Modal animationType="fade" transparent visible={settleModalVisible}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Ionicons name="card-outline" size={40} color="#00D2D3" style={{ alignSelf: 'center', marginBottom: 12 }} />
            <Text style={styles.modalTitle}>Payment Sent?</Text>
            <Text style={styles.modalDesc}>
              Did you complete the UPI payment of{' '}
              <Text style={{ fontWeight: 'bold', color: '#F8FAFC' }}>
                ₹{activeInstruction?.amount.toFixed(2)}
              </Text>{' '}
              to {activeInstruction?.toName}?
            </Text>
            <Text style={styles.modalSubDesc}>
              Tap Yes to log this transaction in the room ledger automatically.
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setSettleModalVisible(false)}
              >
                <Text style={styles.cancelBtnText}>No, Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={logSettlement}>
                <Text style={styles.confirmBtnText}>Yes, Log It</Text>
              </TouchableOpacity>
            </View>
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
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 40,
    marginBottom: 24,
  },
  roomLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  roomName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#F8FAFC',
    marginTop: 2,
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
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEAA7',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 24,
    gap: 8,
  },
  warningBannerText: {
    color: '#2D3436',
    fontWeight: '700',
    fontSize: 12,
    flex: 1,
  },
  nagText: {
    fontSize: 11,
    color: '#94A3B8',
    fontStyle: 'italic',
    marginTop: 4,
  },
  nagBtn: {
    backgroundColor: 'rgba(255, 107, 107, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 107, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  nagBtnText: {
    color: '#FF6B6B',
    fontWeight: '700',
    fontSize: 12,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#94A3B8',
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  balanceList: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 8,
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  memberInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  memberName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#F8FAFC',
  },
  youBadge: {
    fontSize: 10,
    fontWeight: '600',
    backgroundColor: '#6C5CE7',
    color: '#fff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  balanceInfo: {
    alignItems: 'flex-end',
  },
  balanceVal: {
    fontSize: 16,
    fontWeight: '700',
  },
  balanceSub: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
  },
  owedText: {
    color: '#1DD1A1', // Green
  },
  owesText: {
    color: '#FF6B6B', // Red
  },
  emptyCard: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
  },
  settleList: {
    gap: 12,
  },
  settleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  settleInfo: {
    flex: 1,
  },
  settleText: {
    color: '#94A3B8',
    fontSize: 14,
  },
  settleHighlight: {
    color: '#F8FAFC',
    fontWeight: '600',
  },
  settleVal: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FF6B6B',
    marginTop: 4,
  },
  settleBtn: {
    backgroundColor: '#6C5CE7',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  settleBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  ledgerList: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 8,
  },
  ledgerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  ledgerInfo: {
    flex: 1,
    marginRight: 12,
  },
  ledgerDesc: {
    fontSize: 15,
    fontWeight: '600',
    color: '#F8FAFC',
  },
  ledgerMeta: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 4,
  },
  ledgerAmountSection: {
    alignItems: 'flex-end',
    gap: 6,
  },
  ledgerAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: '#475569',
  },
  badgeGreen: {
    backgroundColor: 'rgba(29, 209, 161, 0.2)',
  },
  badgeTeal: {
    backgroundColor: 'rgba(0, 210, 211, 0.2)',
  },
  badgeText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#1E293B',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: '#334155',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#F8FAFC',
    marginBottom: 8,
  },
  modalDesc: {
    fontSize: 13,
    color: '#94A3B8',
    marginBottom: 20,
  },
  modalSubDesc: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 20,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  modalInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 16,
    height: 56,
    marginBottom: 24,
  },
  currencyPrefix: {
    fontSize: 20,
    fontWeight: '700',
    color: '#00D2D3',
    marginRight: 8,
  },
  modalInput: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '700',
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: {
    color: '#94A3B8',
    fontWeight: '600',
  },
  confirmBtn: {
    flex: 1,
    height: 48,
    backgroundColor: '#00D2D3',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmBtnText: {
    color: '#0F172A',
    fontWeight: '700',
  },
});
