import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  TextInput,
  Image,
} from 'react-native';
import { Accelerometer } from 'expo-sensors';
import { NavigationContainer} from "@react-navigation/native";
import {createMaterialTopTabNavigator} from "@react-navigation/material-top-tabs";
import * as Location from 'expo-location';
/*
import { initializeApp, getApps } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { 
  getAuth, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  onAuthStateChanged 
} from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";

const firebaseConfig = {
  apiKey: "AIzaSyCYvVB93PfRp8PPlewQ19cImDa9T9BjNSM",
  authDomain: "f1-exercise-app.firebaseapp.com",
  projectId: "f1-exercise-app",
  storageBucket: "f1-exercise-app.firebasestorage.app",
  messagingSenderId: "744349089608",
  appId: "1:744349089608:web:ff8f9dc6b95d72f1b27d7d",
  measurementId: "G-HZRVKJ0MGS"
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0]
export const db = getFirestore(app);
export const auth = getAuth(app);
*/
const mockUser = { uid: '123', email: 'guest@f1.com' };
type XYZ = { x: number; y: number; z: number };

const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
  Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;

}
 
interface Circuit {
  id: number;
  name: string;
  location: string | null;
  length: number | null;
  image: string | null;
}

interface F1ApiRes {
  response: Circuit[];
  results: number;
}

type FetchState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; message: string };

function CircuitsScreen({setTrackLength, setSelectedCircuit} : {
  setTrackLength: (len: number) => void;
  setSelectedCircuit: (c: Circuit) => void;
}) {


  
  const [state, setState] = useState<FetchState<F1ApiRes>>({
    status: 'idle',
  });

 const fetchCircuits = async () => {
   setState({ status: 'loading'});
   try {
     const res = await fetch('https://v1.formula-1.api-sports.io/circuits', {
       headers : { 'x-apisports-key': '7d586a765a12256a2304c622dc97c263'},
     });
     if(!res.ok) throw new Error(`HTTP error ${res.status}`);
     const data: F1ApiRes = await res.json();
     setState({ status: 'success', data});
   } catch (err) {
     setState({status: 'error', message: (err as Error).message});
   }
 };

 

  useEffect(() => {
    fetchCircuits();
  }, []);

  if (state.status === 'idle' || state.status === 'loading')
    return (
      <View>
        <ActivityIndicator size="large" />
        <Text>Fetching Circuits...</Text>
      </View>
    );

  if (state.status === 'error')
    return (
      <View>
        <Text>Error: {state.message}</Text>
        <TouchableOpacity onPress={fetchCircuits}>
          <Text>Retry</Text>
        </TouchableOpacity>
      </View>
    );
    const circuits = state.status === 'success' ? state.data.response : [];


  return (
   <ScrollView style={styles.screens}> 
    <Text style={styles.tabsTitle}> Pick a circuit to track</Text>
    {circuits.map((item) => (
      <TouchableOpacity
        key={item.id}
        onPress={() => {
          const meters = parseFloat(String(item.length) || "0" ) * 1000;
          if(meters > 0)
          {
            setTrackLength(meters);
            setSelectedCircuit(item);
          }
        }}
        >
        <Text style={styles.circuitsName}> {item.name}</Text>
        <Text style={styles.circuits}> {item.location} | {item.length ?? 'N/A'}</Text>
      </TouchableOpacity>
    ))}
    </ScrollView>
  );
}

function SensorRow({
  title,
  data,
  unit = '',
  color,
}: {
  title: string;
  data: XYZ;
  unit?: string;
  color: string;
}) {
  return (
    <View>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.pillRow}>
        {' '}
        {(['x', 'y', 'z'] as const).map((k) => (
          <View key={k} style={styles.pill}>
            <Text style={styles.pillKey}>{k.toUpperCase()}</Text>
            <Text style={styles.pillVal}>
              {data[k].toFixed(2)}
              {unit}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function DistanceScreen({ trackLength} : {trackLength: number}) {
  const [distanceWalked, setDistanceWalked] = useState(0);
  const [prevCoords, setPrevCoords] = useState<any>(null);
  const [accel, setAccel] = useState<XYZ>({ x: 0, y: 0, z: 0 });
  const [isMoving, setIsMoving] = useState(false);

const prevCoordsRef = useRef<Location.LocationObjectCoords | null>(null);
const isMovingRef = useRef(false)

  useEffect(() => {
    Accelerometer.setUpdateInterval(500);
    const sA = Accelerometer.addListener(data => {
      setAccel(data);
      const totalForce = Math.sqrt(data.x ** 2 + data.y ** 2 + data.z ** 2);
      const moving = totalForce > 1.2;
      setIsMoving(moving)
      isMovingRef.current = moving;
    });

    let locSub: any;
    (async () => {
      let {status} = await Location.requestForegroundPermissionsAsync();
      if(status !== "granted" ) return;

      locSub = await Location.watchPositionAsync(
        {accuracy: Location.Accuracy.Balanced, distanceInterval: 5},
        (location) => {
          if(isMovingRef.current && prevCoordsRef.current) {
            const gap = calculateDistance(
              prevCoordsRef.current.latitude, prevCoordsRef.current.longitude,
              location.coords.latitude, location.coords.longitude
            );
            if(gap > 0 && gap < 30) {
              setDistanceWalked(prev => prev + gap);
            }
          }
         prevCoordsRef.current = location.coords;
        }
      );
    })();

    return () => {
      sA.remove();
      if(locSub) locSub.remove();
    };
  }, []);
  const progress = (distanceWalked / trackLength) * 100;

  return(
    <ScrollView style={styles.screens}>
      <View>
        <Text style={styles.tabsTitle}> Current Lap Progress</Text>
        <View style={styles.progressTray}>
          <View style={[styles.progressBarFill, { width: `${Math.min(progress, 100)}% `}]} />
        </View>
        <Text style={styles.pillVal}>{progress.toFixed(2)}% Complete</Text>
        <Text style={styles.stats}>{distanceWalked.toFixed(1)}M / {trackLength}M</Text>
      </View>

      <View>
        <Text style={styles.stats}> Current Sensor Status</Text>
        <Text style={[styles.statusText, {color: isMoving ? "#00ff00" : "#ff3333"}]}>
        {isMoving ? "USER IS MOVING :)" : "USER IS NOT MOVING :("}
        </Text>
      </View>
    </ScrollView >
  )
}

function CircuitDetialsScreen({circuit} : {circuit: Circuit | null}) {
  const [imageErorr, sestImageError] = useState(false);

  if(!circuit ) {
    return(
      <View style={styles.screens}>
        <Text>Tap a circuit on the circuits tab to see the details here </Text>
      </View>
    );
  }

  return(
    <ScrollView>
      <View style={styles.screens}>
        <Text style={styles.stats}>{circuit.name}</Text>
        <View>
          <Text style={styles.stats}> {circuit.location ?? "unknown" }</Text>
          <Text style={styles.stats}> {circuit.length ?? "N/A" }</Text>
        </View>
      </View>

      <View>
        {circuit.image && !imageErorr ? (
          <Image
          source={{uri:circuit.image}}
          style={{ width: "100%", height: 220}}
          resizeMode="contain"
          onError={() => sestImageError(true)}
          />
        ) : (
          <View>
            <Text> No circuit image avialable</Text> 
          </View>
        )}
      </View>
    </ScrollView>
  )
}

const Tab = createMaterialTopTabNavigator();
/*
function AuthScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handle = async (mode: "login" | "register") => {
    setLoading(true);
    setError("");
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        await createUserWithEmailAndPassword(auth, email, password);
      }
    } catch (err: any) {
      setError(err.message);
    } finally{
      setLoading(false);
    }
  };
  
  
  return (
    <View>
      <Text> F1 Exercise App </Text>

      {error ? <Text>{error}</Text>: null}

      <TextInput 
      placeholder="Email"
      placeholderTextColor="#888"
      value={email}
      onChangeText={setEmail}
      autoCapitalize="none"
      keyboardType="email-address"
      />

       <TextInput 
      placeholder="Password"
      placeholderTextColor="#888"
      value={password}
      onChangeText={setPassword}
      secureTextEntry
      />

      {loading ? (
        <ActivityIndicator/>
      ) : (
        <View>
          <TouchableOpacity style={{flex:1}}
            onPress={() => handle("login")}
            >
            <Text> Log In </Text>
          </TouchableOpacity>

          <TouchableOpacity style={{flex:1}}
            onPress={() => handle("register")}
            >
            <Text> Sign Up </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
*/

function MainApp({trackLength, setTrackLength, selectedCircuit, setSelectedCircuit}: any) {
  return (
     <Tab.Navigator screenOptions={{
            tabBarStyle: {backgroundColor: "#15151e"},
            tabBarActiveTintColor: "#e10600",
            tabBarInactiveTintColor: "#888",
          }}>
          <Tab.Screen name= "Circuits">
            {() => <CircuitsScreen setTrackLength={setTrackLength}
             selectedCircuit={selectedCircuit} 
             setSelectedCircuit={setSelectedCircuit}
            />}
           </Tab.Screen>
          <Tab.Screen name= "Distance">
          {() => <DistanceScreen trackLength={trackLength} />}
          </Tab.Screen>
          <Tab.Screen name= "Circuit Info">
          {() => <CircuitDetialsScreen circuit={selectedCircuit} />}
          </Tab.Screen>
      </Tab.Navigator>
  );
}

export default function App() {
  const [user, setUser] = useState<any>({name:  "Guest"});
  const [checkingAuth, setCheckingAuth] = useState(false);
  const [selectedTrackLength, setSelectedTrackLength] = useState(5891);
  const [selectedCircuit, setSelectedCircuit] = useState<Circuit | null>(null);

/*
  useEffect(() => {
    const unSubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setCheckingAuth(false);
    });
    return () => unSubscribe();
  }, []);
*/
  if(checkingAuth)
  return(
    <View>
      <ActivityIndicator/>
    </View>
  );
 
  return (
    <NavigationContainer>
      <SafeAreaView style={{flex:1, backgroundColor: '#15151e'}}>
        <View style ={styles.header}>
          <Text style={styles.headerTitle}>F1 WORKOUT 🏎️ :) </Text>
          {selectedCircuit && (
            <Text style={styles.headerTitle}>{selectedCircuit.name}</Text>
          )}
        </View>
        <MainApp
        trackLength={selectedTrackLength} 
        setTrackLength={setSelectedTrackLength} 
        selectedCircuit={selectedCircuit} 
        setSelectedCircuit={setSelectedCircuit} />
      </SafeAreaView>
    </NavigationContainer>
  );
}
const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#555',
    marginBottom: 10,
    letterSpacing: 0.4,
  },
  pillRow: { flexDirection: 'row', gap: 8 },
  pill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
    gap: 2,
  },
  pillKey: { fontSize: 11, fontWeight: '700' },
  pillVal: { fontSize: 18, fontWeight: '700', textAlign: 'center', paddingBottom: 15, paddingTop: 10},
  statusText: {fontSize: 20, fontWeight: '800', textAlign: 'center', paddingBottom: 10 }, 
  progressBarFill: {height: '100%', backgroundColor: "#ff3333", paddingBottom: 10},
  progressTray: {height: 20, backgroundColor: "#333"},
  headerTitle: {fontSize: 20, fontWeight: '800', color: "#ffffff", textAlign: "center"},
  stats: {fontSize: 18, fontWeight: '700', textAlign: "center", paddingBottom: 15 },
  circuits: {fontSize: 16, fontWeight: '600' , paddingTop: 10, color: '#aaaaaa'},
  tabsTitle: {fontSize: 20, fontWeight: '900' , paddingTop: 10, paddingBottom: 10, textAlign: "center"},
  circuitsName: {fontSize: 18, fontWeight: '700' , paddingTop: 5},
  screens: {backgroundColor: "C6D8D3"}

  

});