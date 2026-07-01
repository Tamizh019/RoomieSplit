import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../services/supabase';
import { Ionicons } from '@expo/vector-icons';

export default function DetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [expense, setExpense] = useState<any | null>(null);
  const [splits, setSplits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchDetail() {
      if (!id) return;
      try {
        // 1. Fetch expense details
        const { data: exp, error: expError } = await supabase
          .from('expenses')
          .select(`
            id,
            description,
            amount,
            paid_by,
            is_pool_deposit,
            is_pool_expense,
            created_at,
            profiles:paid_by (display_name)
          `)
          .eq('id', id)
          .single();

        if (expError) throw expError;
        setExpense(exp);

        // 2. Fetch splits
        const { data: splitData, error: splitError } = await supabase
          .from('splits')
          .select(`
            id,
            user_id,
            amount,
            profiles:user_id (display_name)
          `)
          .eq('expense_id', id);

        if (splitError) throw splitError;
        setSplits(splitData || []);
      } catch (e) {
        console.error('Error fetching expense details:', e);
      } finally {
        setLoading(false);
      }
    }
    fetchDetail();
  }, [id]);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#00D2D3" />
      </View>
    );
  }

  if (!expense) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>Transaction not found.</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const date = new Date(expense.created_at).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#F8FAFC" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Transaction Details</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Main Details Card */}
        <View style={styles.card}>
          <Text style={styles.description}>{expense.description}</Text>
          <Text style={styles.amount}>₹{Number(expense.amount).toFixed(2)}</Text>
          <Text style={styles.date}>{date}</Text>

          <View style={styles.divider} />

          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Paid By</Text>
            <Text style={styles.metaVal}>{expense.profiles?.display_name || 'System'}</Text>
          </View>

          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Type</Text>
            <Text style={styles.metaVal}>
              {expense.is_pool_deposit
                ? 'Pool Deposit'
                : expense.is_pool_expense
                ? 'Pool Purchase'
                : 'Direct Purchase'}
            </Text>
          </View>
        </View>

        {/* Splits Section */}
        {splits.length > 0 && (
          <View style={styles.splitsContainer}>
            <Text style={styles.splitsTitle}>Splits Breakdown</Text>
            <View style={styles.splitsList}>
              {splits.map((s) => (
                <View key={s.id} style={styles.splitRow}>
                  <Text style={styles.splitName}>{s.profiles?.display_name || 'Roommate'}</Text>
                  <Text style={styles.splitValue}>₹{Number(s.amount).toFixed(2)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    color: '#94A3B8',
    fontSize: 16,
    marginBottom: 20,
  },
  backBtn: {
    backgroundColor: '#6C5CE7',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  backBtnText: {
    color: '#fff',
    fontWeight: '700',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 40,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1E293B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  scroll: {
    padding: 20,
    gap: 20,
  },
  card: {
    backgroundColor: '#1E293B',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  description: {
    fontSize: 20,
    fontWeight: '700',
    color: '#F8FAFC',
    textAlign: 'center',
  },
  amount: {
    fontSize: 38,
    fontWeight: 'bold',
    color: '#00D2D3',
    marginVertical: 16,
  },
  date: {
    fontSize: 13,
    color: '#94A3B8',
  },
  divider: {
    width: '100%',
    height: 1,
    backgroundColor: '#334155',
    marginVertical: 20,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    paddingVertical: 8,
  },
  metaLabel: {
    color: '#94A3B8',
    fontSize: 14,
  },
  metaVal: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '600',
  },
  splitsContainer: {
    marginTop: 10,
  },
  splitsTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  splitsList: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 4,
  },
  splitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.03)',
  },
  splitName: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '500',
  },
  splitValue: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
  },
});
