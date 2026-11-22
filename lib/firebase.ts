import AsyncStorage from '@react-native-async-storage/async-storage';

import {
    getApp,
    getApps,
    initializeApp,
} from 'firebase/app';

import {
    getReactNativePersistence,
    initializeAuth,
} from 'firebase/auth';

import {
    getFirestore,
} from 'firebase/firestore';

import {
    getStorage,
} from 'firebase/storage';

import {
    getFunctions,
} from 'firebase/functions';

export const firebaseConfig = {
  apiKey: 'AIzaSyAR0jx-knPK7Qz5sncd54mWujMCXHcYyV0',
  authDomain: 'zama-efd10.firebaseapp.com',
  projectId: 'zama-efd10',
  storageBucket: 'zama-efd10.firebasestorage.app',
  messagingSenderId: '12308354392',
  appId: '1:12308354392:web:7a1388471ffa679055812d',
};

const app =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});

export const db = getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app);

export default app;