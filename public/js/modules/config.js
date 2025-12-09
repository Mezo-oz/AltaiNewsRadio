/**
 * Configuration Module
 * Firebase, MapTiler, and app constants
 */

// Firebase Configuration
export const firebaseConfig = {
  apiKey: "AIzaSyABC_rkF2d3MdH_PT_jMQ-tuuKJinUKOvk",
  authDomain: "anrtestmap.firebaseapp.com",
  databaseURL: "https://anrtestmap-default-rtdb.firebaseio.com",
  projectId: "anrtestmap",
  storageBucket: "anrtestmap.appspot.com",
  messagingSenderId: "464513818498",
  appId: "1:464513818498:web:97bb22e5d1de52f6f5bad5"
};

// MapTiler Configuration
export const MAPTILER_KEY = "tfPab5Yj3w7DadMPDfAj";
export const LIGHT_STYLE = `https://api.maptiler.com/maps/streets-v2/style.json?key=${MAPTILER_KEY}`;
export const DARK_STYLE = `https://api.maptiler.com/maps/dataviz-dark/style.json?key=${MAPTILER_KEY}`;

// API Base URL
export const API_BASE = 'https://us-central1-anrtestmap.cloudfunctions.net';

// Region Coordinates
export const regionCoords = {
  ukraine:    { lat: 48.5, lng: 35.5, zoom: 5.5 },
  israel:     { lat: 31.5, lng: 34.8, zoom: 7.5 },
  gaza:       { lat: 31.42, lng: 34.4, zoom: 10.5 },
  iran:       { lat: 32.5, lng: 53.5, zoom: 5 },
  china:      { lat: 24.5, lng: 121, zoom: 6 },
  middleeast: { lat: 29, lng: 44, zoom: 4.5 },
  yemen:      { lat: 15.5, lng: 47.5, zoom: 5.5 },
  syria:      { lat: 35, lng: 38.5, zoom: 6.5 },
  southkorea: { lat: 37.5, lng: 127, zoom: 6.5 },
  venezuela:  { lat: 7, lng: -66, zoom: 5.5 },
  thailand:   { lat: 14, lng: 103, zoom: 5.5 },
  india:      { lat: 30, lng: 75, zoom: 5 }
};

// Source name mappings
export const sourceNameMap = {
  'isw': 'ISW',
  'institute for the study of war': 'ISW',
  'conflict intelligence team': 'CIT',
  'cit': 'CIT',
  'rybar': 'Rybar',
  'reuters': 'Reuters',
  'wall street journal': 'WSJ',
  'wsj': 'WSJ',
  'new york times': 'NYT',
  'nyt': 'NYT',
  'washington post': 'Washington Post',
  'wapo': 'Washington Post',
  'bloomberg': 'Bloomberg',
  'bbc': 'BBC',
  'cnn': 'CNN',
  'associated press': 'AP',
  'ap news': 'AP',
  'al jazeera': 'Al Jazeera',
  'financial times': 'FT',
  'politico': 'Politico',
  'the guardian': 'Guardian',
  'economist': 'Economist',
  'foreign policy': 'Foreign Policy',
  'axios': 'Axios',
  'times of israel': 'Times of Israel',
  'haaretz': 'Haaretz',
  'janes': 'Janes',
  'bellingcat': 'Bellingcat',
  'oryx': 'Oryx'
};

// Event type icons
export const eventIcons = {
  explosion: '/icons/icons8-explosion-50.png',
  missile: '/icons/icons8-missile-50.png',
  battle: '/icons/icons8-battle-50.png',
  nuclear: '/icons/icons8-atomic-bomb-50.png',
  chemical: '/icons/icons8-poison-50.png',
  visit: '/icons/icons8-visit-50.png',
  default: '/icons/icons8-headline-50.png'
};
