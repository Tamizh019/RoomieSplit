import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from './supabase';
import { Session } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Profile = {
  id: string;
  display_name: string;
  upi_id: string;
};

type Room = {
  id: string;
  name: string;
  code: string;
  owner_id: string;
};

type AppContextType = {
  session: Session | null;
  profile: Profile | null;
  room: Room | null; // active room
  members: Profile[]; // active room members
  userRooms: Room[]; // list of all joined rooms
  biometricsEnabled: boolean;
  loading: boolean;
  selectRoom: (roomId: string) => Promise<void>;
  exitRoom: () => Promise<void>;
  setBiometricsEnabled: (enabled: boolean) => Promise<void>;
  refreshData: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [members, setMembers] = useState<Profile[]>([]);
  const [userRooms, setUserRooms] = useState<Room[]>([]);
  const [biometricsEnabled, setBiometricsEnabledState] = useState(false);
  const [loading, setLoading] = useState(true);

  // Load details of a specific selected active room
  const loadActiveRoom = async (roomId: string) => {
    try {
      const { data: activeRoom, error: roomError } = await supabase
        .from('rooms')
        .select('*')
        .eq('id', roomId)
        .single();

      if (roomError) throw roomError;
      setRoom(activeRoom);

      const { data: allMembers, error: membersError } = await supabase
        .from('room_members')
        .select(`
          user_id,
          profiles:user_id (
            id,
            display_name,
            upi_id
          )
        `)
        .eq('room_id', roomId);

      if (membersError) throw membersError;

      const parsedMembers: Profile[] = (allMembers || []).map((m: any) => m.profiles);
      setMembers(parsedMembers);
    } catch (e) {
      console.error('Error loading active room details:', e);
      setRoom(null);
      setMembers([]);
      await AsyncStorage.removeItem('@active_room_id');
    }
  };

  // Fetch profiles, joined rooms, and settings for the authenticated user
  const fetchUserData = async (userId: string) => {
    try {
      // 1. Fetch profile
      const { data: prof, error: profError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (profError) throw profError;
      setProfile(prof);

      // 2. Fetch joined rooms list
      const { data: memEntries, error: memError } = await supabase
        .from('room_members')
        .select('room_id, rooms(*)')
        .eq('user_id', userId);

      if (memError) throw memError;

      const roomsList: Room[] = (memEntries || [])
        .map((entry: any) => entry.rooms)
        .filter(Boolean);
      setUserRooms(roomsList);

      // 3. Load biometrics switch setting
      const bioPref = await AsyncStorage.getItem('@biometrics_enabled');
      setBiometricsEnabledState(bioPref === 'true');

      // 4. Re-load last viewed active room ID if it exists and is valid
      const activeId = await AsyncStorage.getItem('@active_room_id');
      if (activeId && roomsList.some((r) => r.id === activeId)) {
        await loadActiveRoom(activeId);
      } else {
        setRoom(null);
        setMembers([]);
      }
    } catch (e) {
      console.error('Error fetching user data:', e);
    }
  };

  const selectRoom = async (roomId: string) => {
    setLoading(true);
    await AsyncStorage.setItem('@active_room_id', roomId);
    await loadActiveRoom(roomId);
    setLoading(false);
  };

  const exitRoom = async () => {
    setLoading(true);
    await AsyncStorage.removeItem('@active_room_id');
    setRoom(null);
    setMembers([]);
    setLoading(false);
  };

  const setBiometricsEnabled = async (enabled: boolean) => {
    await AsyncStorage.setItem('@biometrics_enabled', enabled ? 'true' : 'false');
    setBiometricsEnabledState(enabled);
  };

  const refreshData = async () => {
    if (session?.user) {
      await fetchUserData(session.user.id);
    }
  };

  const signOut = async () => {
    setLoading(true);
    await supabase.auth.signOut();
    await AsyncStorage.removeItem('@active_room_id');
    setSession(null);
    setProfile(null);
    setRoom(null);
    setMembers([]);
    setUserRooms([]);
    setLoading(false);
  };

  useEffect(() => {
    // 1. Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) {
        fetchUserData(session.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    // 2. Listen for auth updates
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        setSession(newSession);
        if (newSession?.user) {
          setLoading(true);
          await fetchUserData(newSession.user.id);
          setLoading(false);
        } else {
          setProfile(null);
          setRoom(null);
          setMembers([]);
          setUserRooms([]);
          setLoading(false);
        }
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return (
    <AppContext.Provider
      value={{
        session,
        profile,
        room,
        members,
        userRooms,
        biometricsEnabled,
        loading,
        selectRoom,
        exitRoom,
        setBiometricsEnabled,
        refreshData,
        signOut,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
