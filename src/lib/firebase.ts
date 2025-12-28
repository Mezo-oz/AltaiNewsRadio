import { initializeApp } from 'firebase/app';
import { getDatabase, ref, onValue, get } from 'firebase/database';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: "AIzaSyDUfNWgbPHmfyvWXYuGMRP8Gl9k9JCy0tQ", 
  authDomain: "anrtestmap.firebaseapp.com",
  databaseURL: "https://anrtestmap-default-rtdb.firebaseio.com",
  projectId: "anrtestmap",
  storageBucket: "anrtestmap.appspot.com",
  messagingSenderId: "464513818498",
  appId: "1:464513818498:web:97bb22e5d1de52f6f5bad5"
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export const auth = getAuth(app);
export { ref, onValue, get };
