import React, { useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';

const NativeWebView = Platform.OS === 'web' ? null : require('react-native-webview').WebView;

const TASKS_KEY = 'flowchart.tasks';
const HELPER_KEY = 'flowchart.helperUrl';
const GUIDE_SEEN_KEY = 'flowchart.guideSeen';
const CONNECTED_APPS_KEY = 'flowchart.connectedApps';
const ACCOUNT_CONNECTIONS_KEY = 'flowchart.accountConnections';
const DEFAULT_HELPER_URL = Platform.OS === 'web' ? 'http://127.0.0.1:8787' : 'http://192.168.1.100:8787';
const MESSAGE_APPS = [
  { id: 'teamsnap', label: 'TeamSnap', icon: 'TS', url: 'https://www.teamsnap.com/' },
  { id: 'instagram', label: 'Instagram', icon: 'IG', url: 'https://www.instagram.com/' },
  { id: 'messages', label: 'Messages', icon: 'SMS', url: '' },
  { id: 'gmail', label: 'Gmail', icon: 'G', url: 'https://mail.google.com/' },
  { id: 'outlook', label: 'Outlook', icon: 'O', url: 'https://outlook.live.com/' },
  { id: 'google-calendar', label: 'Google Calendar', icon: 'GC', url: 'https://calendar.google.com/' },
  { id: 'more', label: 'More apps', icon: '+', url: '' },
];

const colors = {
  ink: '#34445F',
  muted: '#7B879D',
  soft: '#F7F9FC',
  card: '#FFFFFF',
  purple: '#7D8FD6',
  purpleSoft: '#EEF1FB',
  green: '#72B49F',
  orange: '#D9A16F',
  line: '#E4E9F1',
};

const HOLIDAYS = {
  US: [
    ['01-01', "New Year's Day"], ['01-19', 'Martin Luther King Jr. Day'], ['02-16', "Presidents' Day"],
    ['05-25', 'Memorial Day'], ['06-19', 'Juneteenth'], ['07-04', 'Independence Day'], ['09-07', 'Labor Day'],
    ['10-12', 'Columbus Day'], ['11-11', 'Veterans Day'], ['11-26', 'Thanksgiving Day'], ['12-25', 'Christmas Day'],
  ],
  CA: [['01-01', "New Year's Day"], ['07-01', 'Canada Day'], ['09-07', 'Labour Day'], ['10-12', 'Thanksgiving Day'], ['12-25', 'Christmas Day']],
  UK: [['01-01', "New Year's Day"], ['04-03', 'Good Friday'], ['05-04', 'Early May Bank Holiday'], ['08-31', 'Summer Bank Holiday'], ['12-25', 'Christmas Day'], ['12-26', 'Boxing Day']],
};

function formatDue(value) {
  if (!value) return 'No time set';
  return value;
}

function getTimeLabel(value) {
  const text = String(value || '');
  const match12 = text.match(/\d{1,2}:\d{2}\s?(?:AM|PM)/i);
  if (match12) return match12[0];
  const match24 = text.match(/(?:[01]?\d|2[0-3]):[0-5]\d/);
  return match24 ? match24[0] : 'Any time';
}

function getHour24(value) {
  const text = String(value || '');
  const match12 = text.match(/(\d{1,2}):\d{2}\s?(AM|PM)/i);
  if (match12) {
    const hour = Number(match12[1]) % 12;
    return hour + (match12[2].toUpperCase() === 'PM' ? 12 : 0);
  }
  const match24 = text.match(/(?:[01]?\d|2[0-3]):[0-5]\d/);
  return match24 ? Number(match24[0].split(':')[0]) : null;
}

function formatMilitaryTime(hour, minute) {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function getOfflineHelperAnswer(question, mode) {
  if (mode === 'plan') {
    return `Offline planning helper\n\nStart with the fixed-time parts of your day, then add the most important assignment, a short break, and time to sleep. Try this pattern:\n1. Fixed activity\n2. 25–45 minutes of homework\n3. 5–10 minute break\n4. Practice, exercise, or free time\n\nWrite down what time each activity starts and check that the plan leaves enough travel and rest time. This is a suggestion, not a guarantee.\n\nYour note: ${question}`;
  }
  return `Offline homework helper\n\nI can still guide your thinking without internet. First, write what the problem is asking, list the facts you know, and try one small step. Then compare your work with a similar example using different numbers. Do not copy an answer without understanding why it works.\n\nYour question: ${question}`;
}

function TimeWheel({ label, value, minimum, maximum, onChange }) {
  const lastY = useRef(null);
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (_, gesture) => { lastY.current = gesture.y0; },
    onPanResponderMove: (_, gesture) => {
      if (lastY.current === null) lastY.current = gesture.moveY;
      const distance = lastY.current - gesture.moveY;
      if (Math.abs(distance) < 18) return;
      const steps = Math.trunc(distance / 18);
      onChange(value + steps, minimum, maximum);
      lastY.current = gesture.moveY;
    },
    onPanResponderRelease: () => { lastY.current = null; },
    onPanResponderTerminate: () => { lastY.current = null; },
  }), [maximum, minimum, onChange, value]);
  const previous = value <= minimum ? maximum : value - 1;
  const next = value >= maximum ? minimum : value + 1;
  return <View style={styles.timeWheel}><Text style={styles.timeWheelLabel}>{label}</Text><View {...responder.panHandlers} style={styles.timeWheelTouch}><Text style={styles.timeWheelNeighbor}>{previous}</Text><View style={styles.timeWheelValue}><Text style={styles.timeWheelValueText}>{value}</Text></View><Text style={styles.timeWheelNeighbor}>{next}</Text><Text style={styles.timeWheelHint}>Drag up/down</Text></View></View>;
}

function getWeekDays(anchor) {
  const start = new Date(anchor);
  start.setDate(start.getDate() - start.getDay());
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

function getMonthCells(anchor) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay());
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

function sameDay(first, second) {
  return first.getFullYear() === second.getFullYear() && first.getMonth() === second.getMonth() && first.getDate() === second.getDate();
}

function nthWeekday(year, month, weekday, nth) {
  const date = new Date(year, month, 1);
  date.setDate(1 + ((weekday - date.getDay() + 7) % 7) + (nth - 1) * 7);
  return date;
}

function lastWeekday(year, month, weekday) {
  const date = new Date(year, month + 1, 0);
  date.setDate(date.getDate() - ((date.getDay() - weekday + 7) % 7));
  return date;
}

function getHolidayLabel(date, country) {
  const key = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const fixed = (HOLIDAYS[country] || HOLIDAYS.US).find(([holidayKey]) => holidayKey === key);
  if (fixed) return fixed[1];
  if (country === 'US') {
    const year = date.getFullYear();
    const floating = [[nthWeekday(year, 0, 1, 3), 'Martin Luther King Jr. Day'], [nthWeekday(year, 1, 1, 3), "Presidents' Day"], [lastWeekday(year, 4, 1), 'Memorial Day'], [nthWeekday(year, 8, 1, 1), 'Labor Day'], [nthWeekday(year, 9, 1, 2), 'Columbus Day'], [nthWeekday(year, 10, 4, 4), 'Thanksgiving Day']];
    return floating.find(([holidayDate]) => sameDay(holidayDate, date))?.[1] || '';
  }
  return '';
}

function formatDateLabel(date) {
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function toDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function App() {
  const [tab, setTab] = useState('planner');
  const [tasks, setTasks] = useState([]);
  const [newTask, setNewTask] = useState('');
  const [newDue, setNewDue] = useState('Today · 4:00 PM');
  const [newDate, setNewDate] = useState(new Date());
  const [newDates, setNewDates] = useState([new Date()]);
  const [newHour, setNewHour] = useState(16);
  const [newMinute, setNewMinute] = useState(30);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [newRepeat, setNewRepeat] = useState('Never');
  const [newLocation, setNewLocation] = useState('');
  const [helperUrl, setHelperUrl] = useState(DEFAULT_HELPER_URL);
  const [question, setQuestion] = useState('');
  const [helperMode, setHelperMode] = useState('plan');
  const [answer, setAnswer] = useState('');
  const [thinking, setThinking] = useState(false);
  const [homeworkImages, setHomeworkImages] = useState([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef(null);
  const [calendarMode, setCalendarMode] = useState('week');
  const [holidayCountry, setHolidayCountry] = useState('US');
  const [countryName, setCountryName] = useState('United States');
  const [holidayEntries, setHolidayEntries] = useState([]);
  const [locationSuggestions, setLocationSuggestions] = useState([]);
  const [messageSource, setMessageSource] = useState('all');
  const [connectedApps, setConnectedApps] = useState([]);
  const [accountConnections, setAccountConnections] = useState({});
  const [messagePickerOpen, setMessagePickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchNotice, setSearchNotice] = useState('');
  const [browserTabs, setBrowserTabs] = useState([]);
  const [activeBrowserTabId, setActiveBrowserTabId] = useState(null);
  const [focusSeconds, setFocusSeconds] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showWelcomeGuide, setShowWelcomeGuide] = useState(false);
  const [guideStep, setGuideStep] = useState(0);
  const isDark = useColorScheme() === 'dark';
  const [isOnline, setIsOnline] = useState(() => Platform.OS !== 'web' || typeof navigator === 'undefined' || navigator.onLine !== false);
  const [answerSource, setAnswerSource] = useState('online');

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const update = () => setIsOnline(window.navigator.onLine !== false);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(TASKS_KEY), AsyncStorage.getItem(HELPER_KEY), AsyncStorage.getItem(GUIDE_SEEN_KEY), AsyncStorage.getItem(CONNECTED_APPS_KEY), AsyncStorage.getItem(ACCOUNT_CONNECTIONS_KEY)]).then(([savedTasks, savedUrl, guideSeen, savedApps, savedConnections]) => {
      if (savedTasks) setTasks(JSON.parse(savedTasks));
      if (savedUrl) setHelperUrl(savedUrl);
      if (savedApps) setConnectedApps(JSON.parse(savedApps));
      if (savedConnections) setAccountConnections(JSON.parse(savedConnections));
      if (!guideSeen) { setGuideStep(0); setShowWelcomeGuide(true); }
      setLoaded(true);
    }).catch(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  }, [tasks, loaded]);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(CONNECTED_APPS_KEY, JSON.stringify(connectedApps));
  }, [connectedApps, loaded]);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(ACCOUNT_CONNECTIONS_KEY, JSON.stringify(accountConnections));
  }, [accountConnections, loaded]);

  useEffect(() => {
    if (!showWelcomeGuide) return;
    if (guideStep === 0 && tasks.length > 0) setGuideStep(1);
    if (guideStep === 1 && tab === 'calendar') setGuideStep(2);
    if (guideStep === 2 && tab === 'ai') setGuideStep(3);
    if (guideStep === 3 && tab === 'messages' && connectedApps.length > 0) setGuideStep(4);
  }, [showWelcomeGuide, guideStep, tasks.length, tab, connectedApps.length]);

  useEffect(() => {
    if (!focusRunning) return undefined;
    const timer = setInterval(() => {
      setFocusSeconds((current) => {
        if (current <= 1) {
          setFocusRunning(false);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [focusRunning]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== 'granted') return;
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const places = await Location.reverseGeocodeAsync(position.coords);
        const place = places[0];
        const iso = place?.isoCountryCode?.toUpperCase();
        if (active && iso) {
          setHolidayCountry(iso);
          setCountryName(place.country || iso);
        }
      } catch {
        // The calendar keeps the United States preset if location permission is declined.
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${selectedDate.getFullYear()}/${holidayCountry}`);
        if (!response.ok) return;
        const entries = await response.json();
        if (active) setHolidayEntries(entries);
      } catch {
        if (active) setHolidayEntries([]);
      }
    })();
    return () => { active = false; };
  }, [holidayCountry, selectedDate.getFullYear()]);

  useEffect(() => {
    if (newLocation.trim().length < 3) {
      setLocationSuggestions([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(newLocation.trim())}`);
        if (response.ok) setLocationSuggestions(await response.json());
      } catch {
        setLocationSuggestions([]);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [newLocation]);

  const completed = useMemo(() => tasks.filter((task) => task.done).length, [tasks]);

  function addTask() {
    if (!newTask.trim()) {
      Alert.alert('Add an assignment', 'Write a short name first, like “Math worksheet”.');
      return;
    }
    const dates = newDates.length ? newDates : [newDate];
    setTasks((current) => [{ id: String(Date.now()), title: newTask.trim(), dates: dates.map(toDateKey), date: toDateKey(dates[0]), due: `${formatDateLabel(dates[0])} · ${formatMilitaryTime(newHour, newMinute)}`, repeat: newRepeat, location: newLocation.trim(), done: false }, ...current]);
    setNewTask('');
    setNewLocation('');
    setNewDates([new Date()]);
    setNewDate(new Date());
    setNewRepeat('Never');
    setNewDue('Today · 4:00 PM');
    setNewHour(16);
    setNewMinute(30);
    setShowDatePicker(false);
  }

  function toggleTask(id) {
    setTasks((current) => current.map((task) => task.id === id ? { ...task, done: !task.done } : task));
  }

  function toggleDateSelection(date) {
    setNewDates((current) => {
      const key = toDateKey(date);
      const exists = current.some((item) => toDateKey(item) === key);
      const next = exists ? current.filter((item) => toDateKey(item) !== key) : [...current, date];
      if (next.length) setNewDate(next[0]);
      return next.length ? next : current;
    });
  }

  async function addHomeworkPhoto() {
    if (photoBusy) return;
    setPhotoBusy(true);
    try {
      const result = Platform.OS === 'web'
        ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: false, base64: true })
        : await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: false, base64: true });
      const asset = result.canceled ? null : result.assets?.[0];
      if (asset) setHomeworkImages((current) => [...current, { uri: asset.uri, dataUrl: asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : '' }].slice(-3));
    } catch {
      Alert.alert('Photo unavailable', 'Please allow camera or photo access, then try again.');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function startVoiceNote() {
    if (Platform.OS !== 'web') {
      Alert.alert('Voice notes on web', 'Open the web version on your laptop or PC to record and transcribe a voice note.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      Alert.alert('Voice recording unavailable', 'This browser does not support microphone recording. Try the latest Chrome or Edge.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = SpeechRecognition ? new SpeechRecognition() : null;
      if (recognition) {
        recognition.continuous = true;
        recognition.interimResults = false;
        recognition.onresult = (event) => {
          const words = Array.from(event.results).slice(event.resultIndex).map((result) => result[0].transcript).join(' ');
          setQuestion((current) => `${current} ${words}`.trim());
        };
        recognition.start();
      }
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        recognition?.stop();
      };
      recorder.start();
      recorderRef.current = { recorder, recognition };
      setRecording(true);
    } catch {
      Alert.alert('Microphone permission needed', 'Allow microphone access in your browser, then try again.');
    }
  }

  function stopVoiceNote() {
    recorderRef.current?.recorder?.stop();
    recorderRef.current = null;
    setRecording(false);
  }

  const repeatOptions = ['Never', 'Every day', 'Every week'];
  const calendarDays = getWeekDays(selectedDate);
  const monthCells = getMonthCells(selectedDate);
  const datePickerCells = getMonthCells(newDate);
  const monthLabel = selectedDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const holidays = HOLIDAYS[holidayCountry] || HOLIDAYS.US;

  function isTaskOnDate(task, date) {
    const startKey = task.date || task.dates?.[0];
    if (startKey && toDateKey(date) < startKey) return false;
    if (task.repeat === 'Every day') return true;
    if (task.repeat === 'Every week') return task.dates?.some((key) => new Date(`${key}T00:00:00`).getDay() === date.getDay()) || (task.date ? new Date(`${task.date}T00:00:00`).getDay() === date.getDay() : true);
    if (task.dates?.length) return task.dates.includes(toDateKey(date));
    if (task.date) return sameDay(new Date(`${task.date}T00:00:00`), date);
    return sameDay(date, selectedDate);
  }

  function getHolidayForDate(date) {
    const key = toDateKey(date);
    const dynamic = holidayEntries.find((entry) => entry.date === key);
    return dynamic?.localName || dynamic?.name || getHolidayLabel(date, holidayCountry);
  }

  function toggleMessageApp(id) {
    setConnectedApps((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function openWebsite(app) {
    if (!isOnline) {
      Alert.alert('You are offline', 'Saved assignments and the offline helper still work. Reconnect to sign in to another app.');
      return;
    }
    if (app?.url) {
      setAccountConnections((current) => ({ ...current, [app.id]: 'sign-in-opened' }));
      openInAppTab(app.url, `${app.label} sign in`);
    }
    else Alert.alert('This app needs phone access', 'Messages is controlled by your phone. FlowChart can remember your selection, but it cannot read private messages without an official connection and permission.' );
  }

  function accountStatus(app) {
    if (accountConnections[app.id] === 'sign-in-opened') return 'Sign-in opened in FlowChart';
    if (!app.url) return 'Needs a native phone connection';
    return 'Ready to connect securely';
  }

  function openInAppTab(url, title) {
    if (!url) return;
    const existing = browserTabs.find((browserTab) => browserTab.url === url);
    if (existing) {
      setActiveBrowserTabId(existing.id);
    } else {
      const nextTab = { id: `${Date.now()}-${browserTabs.length}`, url, title };
      setBrowserTabs((current) => [...current, nextTab]);
      setActiveBrowserTabId(nextTab.id);
    }
    setTab('browser');
  }

  function closeInAppTab(id) {
    const index = browserTabs.findIndex((browserTab) => browserTab.id === id);
    const nextTabs = browserTabs.filter((browserTab) => browserTab.id !== id);
    setBrowserTabs(nextTabs);
    if (activeBrowserTabId === id) {
      const nextTab = nextTabs[Math.max(0, index - 1)];
      setActiveBrowserTabId(nextTab?.id || null);
      if (!nextTab) setTab('explore');
    }
  }

  function searchDuckDuckGo() {
    const query = searchQuery.trim();
    if (!query) {
      setSearchNotice('Type something to search first.');
      return;
    }
    if (!isOnline) {
      setSearchNotice('You are offline. Web search needs an internet connection.');
      return;
    }
    setSearchNotice('Opening DuckDuckGo in a FlowChart tab…');
    openInAppTab(`https://duckduckgo.com/?q=${encodeURIComponent(query)}`, 'DuckDuckGo');
  }

  function formatFocusTime() {
    return `${String(Math.floor(focusSeconds / 60)).padStart(2, '0')}:${String(focusSeconds % 60).padStart(2, '0')}`;
  }

  async function closeWelcomeGuide() {
    setShowWelcomeGuide(false);
    await AsyncStorage.setItem(GUIDE_SEEN_KEY, 'true');
  }

  function skipGuideStep() {
    const nextStep = guideStep + 1;
    if (nextStep > 4) {
      closeWelcomeGuide();
      return;
    }
    setGuideStep(nextStep);
  }

  function openMap(location) {
    if (!location) return;
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`);
  }

  async function saveHelperUrl(value) {
    setHelperUrl(value);
    await AsyncStorage.setItem(HELPER_KEY, value);
  }

  async function askAI() {
    if (!question.trim() || thinking) return;
    setThinking(true);
    setAnswer('');
    setAnswerSource('online');
    if (!isOnline) {
      setAnswer(getOfflineHelperAnswer(question.trim(), helperMode));
      setAnswerSource('offline');
      setThinking(false);
      return;
    }
    try {
      const onLocalWeb = Platform.OS === 'web' && typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
      const endpoint = Platform.OS === 'web' && !onLocalWeb ? '/api/ai' : `${helperUrl.replace(/\/$/, '')}/ai`;
      const modeInstruction = helperMode === 'plan'
        ? 'Focus on planning the student\'s day. Give a realistic schedule with assumptions and 2 or 3 choices.'
        : 'Focus on teaching the homework concept. Give hints and a similar example, but do not give the final answer.';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: `${modeInstruction}\n\nStudent request: ${question.trim()}`, images: homeworkImages.map((image) => image.dataUrl).filter(Boolean) }),
      });
      const raw = await response.text();
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error('The AI helper returned an unexpected response. Check that the helper is running and try again.');
      }
      if (!response.ok) throw new Error(data.error || 'The helper could not answer.');
      setAnswer(data.answer);
    } catch (error) {
      setAnswerSource('offline');
      setAnswer(error?.name === 'TypeError' ? `${getOfflineHelperAnswer(question.trim(), helperMode)}\n\nThe online helper could not be reached, so FlowChart used its offline guide.` : (error?.message || 'I could not reach the AI right now. Please check the Wi-Fi and the helper.'));
    } finally {
      setThinking(false);
    }
  }

  const guideSteps = [
    { title: 'Make an appointment', text: 'Try it yourself: type an assignment or appointment, choose a date, add a time, and press “Add to my flow”.' },
    { title: 'Open Calendar', text: 'Tap Calendar in the bottom bar. Try Week and Month, then tap a date to see what is planned.' },
    { title: 'Try AI helper', text: 'Tap AI helper. Type a question, record a voice note, or add a homework photo. Ask for a hint.' },
    { title: 'Choose message apps', text: 'Tap Messages, choose an app, and press Done. FlowChart remembers your choices.' },
    { title: 'You did it!', text: 'You have toured the main FlowChart tools. Now you can explore at your own pace.' },
  ];

  const app = (
    <SafeAreaView style={[styles.safe, isDark && styles.darkSafe]}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={isDark && styles.darkScroll} contentContainerStyle={[styles.page, isDark && styles.darkPage]} keyboardShouldPersistTaps="handled">
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.eyebrow}>FLOWCHART</Text>
              <Text style={[styles.title, isDark && styles.darkText]}>Make time for what matters.</Text>
            </View>
            <View style={styles.headerActions}><View style={[styles.connectionPill, isOnline ? styles.connectionPillOnline : styles.connectionPillOffline]}><Text style={styles.connectionPillText}>{isOnline ? 'Online' : 'Offline'}</Text></View><Pressable onPress={() => { setGuideStep(0); setTab('planner'); setShowWelcomeGuide(true); }} style={styles.guideCorner}><Text style={styles.guideCornerText}>?</Text></Pressable><View style={styles.avatar}><Text style={styles.logoBolt}>ϟ</Text><Text style={styles.logoLetters}>FC</Text></View></View>
          </View>

          {tab === 'planner' && (
            <>
              <View style={styles.heroCard}>
                <View style={styles.heroCopy}>
                  <Text style={styles.heroKicker}>TODAY'S FLOW</Text>
                  <Text style={styles.heroTitle}>{completed}/{tasks.length || 0} tasks complete</Text>
                  <Text style={styles.heroText}>Small steps now make tomorrow easier.</Text>
                </View>
                <View style={styles.progressRing}><Text style={styles.progressText}>{tasks.length ? Math.round((completed / tasks.length) * 100) : 0}%</Text></View>
              </View>

              <View style={[styles.focusCard, isDark && styles.darkSurface]}><View style={styles.focusCopy}><Text style={[styles.focusLabel, isDark && styles.darkMuted]}>FOCUS TIMER</Text><Text style={[styles.focusTitle, isDark && styles.darkText]}>{formatFocusTime()}</Text><Text style={[styles.helperHint, isDark && styles.darkMuted]}>A quiet study session with a gentle break afterward.</Text></View><View style={styles.focusButtons}><Pressable onPress={() => setFocusRunning((current) => !current)} style={styles.focusButton}><Text style={styles.focusButtonText}>{focusRunning ? 'Pause' : 'Start'}</Text></Pressable><Pressable onPress={() => { setFocusRunning(false); setFocusSeconds(25 * 60); }} style={styles.focusReset}><Text style={styles.focusResetText}>Reset</Text></Pressable></View></View>

              <Text style={[styles.sectionTitle, isDark && styles.darkText]}>Add an assignment</Text>
              <View style={[styles.addCard, isDark && styles.darkSurface]}>
                <TextInput value={newTask} onChangeText={setNewTask} placeholder="What needs doing?" placeholderTextColor={colors.muted} style={styles.input} />
                <Pressable onPress={() => setShowDatePicker((current) => !current)} style={styles.dateButton}><Text style={styles.dateButtonText}>{newDates.length} date{newDates.length === 1 ? '' : 's'} selected</Text><Text style={styles.dateButtonIcon}>▦</Text></Pressable>
                {showDatePicker ? <View style={styles.datePicker}><Text style={styles.datePickerTitle}>{newDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text><Text style={styles.helperHint}>Tap one or more dates. The full month is available.</Text><View style={styles.miniGrid}>{datePickerCells.map((date) => <Pressable key={date.toISOString()} onPress={() => toggleDateSelection(date)} style={[styles.miniDay, date.getMonth() !== newDate.getMonth() && styles.miniMuted, newDates.some((item) => sameDay(item, date)) && styles.miniSelected]}><Text style={[styles.miniDayText, newDates.some((item) => sameDay(item, date)) && styles.miniSelectedText]}>{date.getDate()}</Text></Pressable>)}</View></View> : null}
                <Text style={styles.fieldLabel}>Time (24-hour)</Text>
                <Text style={styles.helperHint}>Drag a wheel up or down. Hours run from 1–24 and minutes from 1–60.</Text>
                <View style={styles.timePickerRow}><TimeWheel label="Hour" value={newHour} minimum={1} maximum={24} onChange={(next, minimum, maximum) => setNewHour(Math.max(minimum, Math.min(maximum, next)))} /><Text style={styles.timeColon}>:</Text><TimeWheel label="Minute" value={newMinute} minimum={1} maximum={60} onChange={(next, minimum, maximum) => setNewMinute(Math.max(minimum, Math.min(maximum, next)))} /></View>
                <Text style={styles.selectedTime}>Selected time: {formatMilitaryTime(newHour, newMinute)}</Text>
                <TextInput value={newLocation} onChangeText={setNewLocation} placeholder="Location (optional)" placeholderTextColor={colors.muted} style={[styles.input, styles.dueInput]} />
                {locationSuggestions.length ? <View style={styles.locationSuggestions}>{locationSuggestions.map((suggestion) => <Pressable key={suggestion.place_id} onPress={() => { setNewLocation(suggestion.display_name); setLocationSuggestions([]); }} style={styles.locationSuggestion}><Text numberOfLines={2} style={styles.locationSuggestionText}>{suggestion.display_name}</Text></Pressable>)}</View> : null}
                <Text style={styles.fieldLabel}>Repeat</Text>
                <View style={styles.chipRow}>{repeatOptions.map((option) => <Pressable key={option} onPress={() => setNewRepeat(option)} style={[styles.chip, newRepeat === option && styles.chipActive]}><Text style={[styles.chipText, newRepeat === option && styles.chipTextActive]}>{option}</Text></Pressable>)}</View>
                <Pressable onPress={addTask} style={styles.primaryButton}><Text style={styles.primaryText}>Add to my flow</Text></Pressable>
              </View>

              <View style={styles.sectionRow}><Text style={[styles.sectionTitle, isDark && styles.darkText]}>My assignments</Text><Text style={styles.count}>{tasks.length} total</Text></View>
              {tasks.length === 0 ? (
                <View style={[styles.emptyCard, isDark && styles.darkSurface]}><Text style={styles.emptyIcon}>✦</Text><Text style={[styles.emptyTitle, isDark && styles.darkText]}>Your flow is clear.</Text><Text style={[styles.emptyText, isDark && styles.darkMuted]}>Add one assignment above so nothing gets left behind.</Text></View>
              ) : tasks.map((task) => (
                <Pressable key={task.id} onPress={() => toggleTask(task.id)} style={[styles.taskCard, isDark && styles.darkSurface, task.done && styles.taskDone]}>
                  <View style={[styles.check, task.done && styles.checkDone]}><Text style={styles.checkText}>{task.done ? '✓' : ''}</Text></View>
                  <View style={styles.taskCopy}><Text style={[styles.taskTitle, task.done && styles.taskTitleDone]}>{task.title}</Text><Text style={styles.taskDue}>{formatDue(task.due)}{task.repeat && task.repeat !== 'Never' ? ` · ${task.repeat}` : ''}</Text></View>
                  {task.location ? <Pressable onPress={() => openMap(task.location)} style={styles.mapButton}><Text style={styles.mapButtonText}>Start map</Text></Pressable> : null}<Text style={styles.chevron}>›</Text>
                </Pressable>
              ))}

            </>
          )}

          {tab === 'calendar' && (
            <>
              <View style={[styles.aiIntro, isDark && styles.darkSurface]}><Text style={styles.aiBadge}>MY CALENDAR</Text><Text style={[styles.aiTitle, isDark && styles.darkText]}>See the time clearly.</Text><Text style={[styles.aiText, isDark && styles.darkMuted]}>Switch between a week time grid and a month overview. Repeating plans and holidays stay visible.</Text></View>
              <View style={styles.calendarToolbar}><Pressable onPress={() => setSelectedDate(new Date())} style={styles.todayButton}><Text style={styles.todayText}>Today</Text></Pressable><Pressable onPress={() => setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() - (calendarMode === 'month' ? 30 : 7)))}><Text style={styles.navText}>‹</Text></Pressable><Text style={styles.calendarTitle}>{calendarMode === 'month' ? monthLabel : `${calendarDays[0].toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${calendarDays[6].toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}</Text><Pressable onPress={() => setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() + (calendarMode === 'month' ? 30 : 7)))}><Text style={styles.navText}>›</Text></Pressable></View>
              <View style={styles.modeRow}><Pressable onPress={() => setCalendarMode('week')} style={[styles.modeButton, calendarMode === 'week' && styles.modeButtonActive]}><Text style={[styles.modeText, calendarMode === 'week' && styles.modeTextActive]}>Week</Text></Pressable><Pressable onPress={() => setCalendarMode('month')} style={[styles.modeButton, calendarMode === 'month' && styles.modeButtonActive]}><Text style={[styles.modeText, calendarMode === 'month' && styles.modeTextActive]}>Month</Text></Pressable></View>
              <View style={styles.miniCalendar}><Text style={styles.miniTitle}>{monthLabel}</Text><View style={styles.miniGrid}>{monthCells.map((date) => <Pressable key={date.toISOString()} onPress={() => setSelectedDate(date)} style={[styles.miniDay, date.getMonth() !== selectedDate.getMonth() && styles.miniMuted, sameDay(date, selectedDate) && styles.miniSelected]}><Text style={[styles.miniDayText, sameDay(date, selectedDate) && styles.miniSelectedText]}>{date.getDate()}</Text></Pressable>)}</View></View>
              {calendarMode === 'week' ? <View style={styles.weekGrid}><View style={styles.weekHeader}><Text style={styles.timeHeader}>TIME</Text>{calendarDays.map((date) => <Text key={date.toISOString()} style={[styles.weekDay, sameDay(date, selectedDate) && styles.selectedWeekDay]}>{date.toLocaleDateString(undefined, { weekday: 'short' })}{'\n'}{date.getDate()}</Text>)}</View>{Array.from({ length: 24 }, (_, hourIndex) => <View key={hourIndex} style={styles.timeRow}><Text style={styles.timeLabel}>{hourIndex + 1}:00</Text>{calendarDays.map((date) => { const holiday = getHolidayForDate(date); const eventTasks = tasks.filter((task) => isTaskOnDate(task, date) && getHour24(task.due) === hourIndex + 1); return <View key={date.toISOString()} style={styles.timeCell}>{hourIndex === 0 && holiday ? <Text style={styles.holidayChip}>{holiday}</Text> : null}{eventTasks.map((task) => <Pressable key={task.id} onPress={() => task.location && openMap(task.location)} style={styles.calendarEvent}><Text style={styles.calendarEventText}>{task.title}</Text>{task.location ? <Text style={styles.mapHint}>Start map</Text> : null}</Pressable>)}</View>; })}</View>)}</View> : <View style={styles.monthGrid}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label) => <Text key={label} style={styles.monthWeekday}>{label}</Text>)}{monthCells.map((date) => { const holiday = getHolidayForDate(date); const dateTasks = tasks.filter((task) => isTaskOnDate(task, date)); return <Pressable key={date.toISOString()} onPress={() => setSelectedDate(date)} style={[styles.monthCell, date.getMonth() !== selectedDate.getMonth() && styles.miniMuted, sameDay(date, selectedDate) && styles.monthSelected]}><Text style={styles.monthDate}>{date.getDate()}</Text>{holiday ? <Text style={styles.monthHoliday}>{holiday}</Text> : null}{dateTasks.slice(0, 2).map((task) => <View key={task.id} style={styles.monthEvent}><Text numberOfLines={1} style={styles.monthEventText}>{task.title}</Text></View>)}</Pressable>; })}</View>}
              <View style={styles.holidayPanel}><Text style={styles.sectionTitle}>National holidays</Text><Text style={styles.helperHint}>Location detected: {countryName}. Showing {holidayCountry} holiday dates for {selectedDate.getFullYear()}.</Text><View style={styles.chipRow}>{['US', 'CA', 'UK'].map((country) => <Pressable key={country} onPress={() => { setHolidayCountry(country); setCountryName(country); }} style={[styles.chip, holidayCountry === country && styles.chipActive]}><Text style={[styles.chipText, holidayCountry === country && styles.chipTextActive]}>{country}</Text></Pressable>)}</View>{(holidayEntries.length ? holidayEntries.slice(0, 8).map((entry) => [entry.date, entry.localName || entry.name]) : holidays.slice(0, 8)).map(([key, label]) => <Text key={key} style={styles.holidayLine}>{label}</Text>)}</View>
            </>
          )}

          {tab === 'ai' && (
            <>
              <Text style={[styles.sectionTitle, isDark && styles.darkText]}>AI helper</Text><Text style={[styles.helperHint, isDark && styles.darkMuted]}>Ask FlowChart to plan a student’s day or teach a homework concept with hints and examples.</Text>
              <View style={styles.modeRow}><Pressable onPress={() => setHelperMode('plan')} style={[styles.modeButton, helperMode === 'plan' && styles.modeButtonActive]}><Text style={[styles.modeText, helperMode === 'plan' && styles.modeTextActive]}>Plan my day</Text></Pressable><Pressable onPress={() => setHelperMode('homework')} style={[styles.modeButton, helperMode === 'homework' && styles.modeButtonActive]}><Text style={[styles.modeText, helperMode === 'homework' && styles.modeTextActive]}>Homework help</Text></Pressable></View>
              <View style={[styles.addCard, isDark && styles.darkSurface]}><TextInput value={question} onChangeText={setQuestion} placeholder="What are you stuck on?" placeholderTextColor={colors.muted} style={[styles.input, styles.questionInput, isDark && styles.darkInput]} multiline /><View style={styles.aiButtonRow}><Pressable onPress={recording ? stopVoiceNote : startVoiceNote} style={[styles.voiceButton, recording && styles.voiceButtonActive]}><Text style={styles.voiceText}>{recording ? '■ Stop voice' : '● Voice'}</Text></Pressable><Pressable onPress={addHomeworkPhoto} style={styles.voiceButton}><Text style={styles.voiceText}>{photoBusy ? 'Adding…' : '▣ Add photo'}</Text></Pressable></View>{homeworkImages.length ? <View style={styles.photoRow}>{homeworkImages.map((image, index) => <View key={`${image.uri}-${index}`} style={styles.photoWrap}><Image source={{ uri: image.uri }} style={styles.photoThumb} /><Pressable onPress={() => setHomeworkImages((current) => current.filter((_, photoIndex) => photoIndex !== index))}><Text style={styles.photoRemove}>×</Text></Pressable></View>)}</View> : null}<Pressable disabled={thinking} onPress={askAI} style={[styles.primaryButton, thinking && styles.disabledButton]}><Text style={styles.primaryText}>{thinking ? 'Thinking…' : 'Ask for a hint'}</Text></Pressable></View>
              {answer ? <View style={styles.answerCard}><Text style={styles.answerLabel}>{answerSource === 'offline' ? 'OFFLINE FLOWCHART HELPER' : 'FLOWCHART AI'}</Text><Text style={styles.answerText}>{answer}</Text></View> : <View style={styles.tipCard}><Text style={styles.tipTitle}>Try a real-life note</Text><Text style={styles.tipText}>“I have homework, violin, and swimming today. Help me make a plan with time to relax.”</Text></View>}
              <View style={styles.safetyCard}><Text style={styles.safetyTitle}>A safe suggestion</Text><Text style={styles.safetyText}>This is a suggestion, not a guarantee. Check the plan and change anything that does not fit your day.</Text></View>
              <Text style={styles.sectionTitle}>Computer helper address</Text><TextInput value={helperUrl} onChangeText={saveHelperUrl} autoCapitalize="none" autoCorrect={false} style={styles.inputStandalone} /><Text style={styles.helperHint}>Use the address printed when the computer helper starts. Your key stays on your computer.</Text>
            </>
          )}

          {tab === 'messages' && <>
            <Text style={styles.sectionTitle}>Message apps</Text>
            <Text style={styles.helperHint}>Choose the services you want to use in FlowChart. Then tap Open inside FlowChart to sign in on that service.</Text>
            <Pressable onPress={() => setMessagePickerOpen(true)} style={styles.primaryButton}><Text style={styles.primaryText}>Choose apps</Text></Pressable>
            {connectedApps.length ? <Text style={styles.connectedSummary}>{connectedApps.length} app{connectedApps.length === 1 ? '' : 's'} selected</Text> : <Text style={styles.helperHint}>No message apps selected yet.</Text>}
            {connectedApps.length ? <View style={{ marginTop: 14 }}>{connectedApps.map((id) => { const app = MESSAGE_APPS.find((item) => item.id === id); if (!app) return null; return <View key={app.id} style={styles.websiteRow}><View style={styles.appIcon}><Text style={styles.appIconText}>{app.icon}</Text></View><View style={styles.appCopy}><Text style={styles.appName}>{app.label}</Text><Text style={styles.appStatus}>{accountStatus(app)}</Text></View>{app.url ? <Pressable onPress={() => openWebsite(app)} style={[styles.connectButton, styles.connectedButton]}><Text style={[styles.connectText, styles.connectedText]}>{accountConnections[app.id] === 'sign-in-opened' ? 'Sign in again' : 'Connect account'}</Text></Pressable> : null}</View>; })}</View> : null}
            <View style={styles.messagesCard}><Text style={styles.messageIcon}>☼</Text><Text style={styles.aiTitle}>Connect your accounts</Text><Text style={styles.aiText}>Choose an app, then use its official sign-in page inside FlowChart. FlowChart never asks for or stores your password. Reading messages requires a separate approved OAuth/API connection for that provider.</Text></View>
            <Modal visible={messagePickerOpen} transparent animationType="slide" onRequestClose={() => setMessagePickerOpen(false)}><View style={styles.modalShade}><View style={styles.modalCard}><Text style={styles.sectionTitle}>Choose message apps</Text>{MESSAGE_APPS.map((app) => <Pressable key={app.id} onPress={() => toggleMessageApp(app.id)} style={styles.pickerRow}><Text style={styles.pickerIcon}>{connectedApps.includes(app.id) ? '✓' : '○'}</Text><Text style={styles.appName}>{app.label}</Text></Pressable>)}<Pressable onPress={() => setMessagePickerOpen(false)} style={styles.primaryButton}><Text style={styles.primaryText}>Done</Text></Pressable></View></View></Modal>
          </>}

          {tab === 'explore' && <><View style={[styles.aiIntro, isDark && styles.darkSurface]}><Text style={styles.aiBadge}>EXPLORE ONLINE</Text><Text style={[styles.aiTitle, isDark && styles.darkText]}>Search and connect your tools.</Text><Text style={[styles.aiText, isDark && styles.darkMuted]}>Use DuckDuckGo or connect an account through the service’s official sign-in page.</Text></View><View style={[styles.searchCard, isDark && styles.darkSurface]}><TextInput value={searchQuery} onChangeText={(value) => { setSearchQuery(value); setSearchNotice(''); }} onSubmitEditing={searchDuckDuckGo} returnKeyType="search" placeholder="Search the web" placeholderTextColor={colors.muted} style={[styles.inputStandalone, isDark && styles.darkInput]} /><Pressable onPress={searchDuckDuckGo} style={styles.primaryButton}><Text style={styles.primaryText}>Search with DuckDuckGo</Text></Pressable>{searchNotice ? <Text style={[styles.helperHint, isDark && styles.darkMuted]}>{searchNotice}</Text> : null}</View><Text style={[styles.sectionTitle, isDark && styles.darkText]}>Accounts</Text><Text style={[styles.helperHint, isDark && styles.darkMuted]}>Connect means FlowChart opens the provider’s secure sign-in. Full message import needs provider OAuth setup.</Text>{MESSAGE_APPS.filter((app) => app.url).map((app) => <View key={app.id} style={[styles.websiteRow, isDark && styles.darkSurface]}><View style={styles.appIcon}><Text style={styles.appIconText}>{app.icon}</Text></View><View style={styles.appCopy}><Text style={[styles.appName, isDark && styles.darkText]}>{app.label}</Text><Text style={[styles.appStatus, isDark && styles.darkMuted]}>{accountStatus(app)}</Text></View><Pressable onPress={() => openWebsite(app)} style={styles.connectButton}><Text style={styles.connectText}>{accountConnections[app.id] === 'sign-in-opened' ? 'Sign in again' : 'Connect'}</Text></Pressable></View>)}<Text style={[styles.sectionTitle, isDark && styles.darkText]}>Selected apps</Text><Pressable onPress={() => setMessagePickerOpen(true)} style={styles.secondaryButton}><Text style={styles.secondaryText}>{connectedApps.length ? 'Change app selection' : 'Choose apps'}</Text></Pressable></>}

          {tab === 'browser' && <><View style={styles.browserToolbar}><Pressable onPress={() => setTab('explore')} style={styles.browserBack}><Text style={styles.browserBackText}>‹ Explore</Text></Pressable><Text style={[styles.browserTitle, isDark && styles.darkText]}>In FlowChart</Text><View style={styles.browserSpacer} /></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.browserTabRow}>{browserTabs.map((browserTab) => <Pressable key={browserTab.id} onPress={() => setActiveBrowserTabId(browserTab.id)} style={[styles.browserTab, browserTab.id === activeBrowserTabId && styles.browserTabActive]}><Text numberOfLines={1} style={[styles.browserTabText, browserTab.id === activeBrowserTabId && styles.browserTabTextActive]}>{browserTab.title}</Text><Pressable onPress={() => closeInAppTab(browserTab.id)} hitSlop={8}><Text style={styles.browserClose}>×</Text></Pressable></Pressable>)}</ScrollView>{browserTabs.length ? <View style={styles.browserFrameWrap}><InAppBrowserFrame url={(browserTabs.find((browserTab) => browserTab.id === activeBrowserTabId) || browserTabs[0]).url} title={(browserTabs.find((browserTab) => browserTab.id === activeBrowserTabId) || browserTabs[0]).title} /><Text style={[styles.browserNote, isDark && styles.darkMuted]}>This tab stays inside FlowChart. Some websites may refuse embedded views; your sign-in still happens on the service’s own secure page.</Text></View> : <View style={styles.emptyCard}><Text style={styles.emptyTitle}>No browser tabs open.</Text><Pressable onPress={() => setTab('explore')} style={styles.primaryButton}><Text style={styles.primaryText}>Back to Explore</Text></Pressable></View>}</>}

          {tab === 'guide' && <><Text style={styles.sectionTitle}>How FlowChart works</Text><Text style={styles.helperHint}>A quick guide for your first plan.</Text><View style={styles.guideStep}><Text style={styles.guideNumber}>1</Text><View style={styles.guideCopy}><Text style={styles.guideTitle}>Fill out an assignment</Text><Text style={styles.guideText}>Open My flow, type the assignment, choose one or more dates, add a time, and choose how often it repeats.</Text></View></View><View style={styles.guideStep}><Text style={styles.guideNumber}>2</Text><View style={styles.guideCopy}><Text style={styles.guideTitle}>Use Calendar</Text><Text style={styles.guideText}>Open Calendar to switch between Week and Month. Tap a date to see what is planned and find holidays.</Text></View></View><View style={styles.guideStep}><Text style={styles.guideNumber}>3</Text><View style={styles.guideCopy}><Text style={styles.guideTitle}>Ask the AI helper</Text><Text style={styles.guideText}>Type or record a question, or add a homework photo. Ask for hints and examples, not the final answer.</Text></View></View><View style={styles.guideStep}><Text style={styles.guideNumber}>4</Text><View style={styles.guideCopy}><Text style={styles.guideTitle}>Add message apps</Text><Text style={styles.guideText}>Open Messages, choose the apps on your phone, then complete each service’s sign-in and permission step.</Text></View></View></>}
        </ScrollView>
        <View style={styles.tabBar}>
          <TabButton active={tab === 'planner'} label="My flow" icon="▦" onPress={() => setTab('planner')} />
          <TabButton active={tab === 'calendar'} label="Calendar" icon="□" onPress={() => setTab('calendar')} />
          <TabButton active={tab === 'ai'} label="AI helper" icon="✦" onPress={() => setTab('ai')} />
          <TabButton active={tab === 'messages'} label="Messages" icon="◌" onPress={() => setTab('messages')} />
          <TabButton active={tab === 'explore'} label="Explore" icon="⌕" onPress={() => setTab('explore')} />
        </View>
        {showWelcomeGuide ? <View pointerEvents="box-none" style={styles.guideOverlay}><View style={[styles.guideCoach, isDark && styles.darkSurface]}><View style={styles.guideCoachHeader}><FlowChicken compact /><View style={styles.guideCoachCopy}><Text style={[styles.guideProgress, isDark && styles.darkMuted]}>STEP {Math.min(guideStep + 1, 5)} OF 5</Text><Text style={[styles.guideCoachTitle, isDark && styles.darkText]}>{guideSteps[Math.min(guideStep, 4)].title}</Text></View></View><Text style={[styles.guideCoachText, isDark && styles.darkMuted]}>{guideSteps[Math.min(guideStep, 4)].text}</Text>{guideStep < 4 ? <View style={styles.guideCoachActions}><Pressable onPress={skipGuideStep} style={styles.guideHintButton}><Text style={styles.guideHintText}>Skip this step</Text></Pressable><Text style={[styles.guideWaiting, isDark && styles.darkMuted]}>Click the app yourself</Text></View> : <Pressable onPress={closeWelcomeGuide} style={styles.primaryButton}><Text style={styles.primaryText}>Start exploring</Text></Pressable>}</View></View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );

  if (Platform.OS === 'web') {
    return <View style={styles.webStage}><View style={styles.webPhone}>{app}</View></View>;
  }
  return app;
}

function TabButton({ active, label, icon, onPress }) {
  return <Pressable onPress={onPress} style={styles.tabButton}><Text style={[styles.tabIcon, active && styles.tabActive]}>{icon}</Text><Text style={[styles.tabLabel, active && styles.tabActive]}>{label}</Text></Pressable>;
}

function InAppBrowserFrame({ url, title }) {
  if (Platform.OS === 'web') {
    return React.createElement('iframe', { title, src: url, style: styles.browserFrame, allow: 'camera; microphone; geolocation', referrerPolicy: 'strict-origin-when-cross-origin' });
  }
  return <NativeWebView source={{ uri: url }} style={styles.browserFrame} startInLoadingState allowsBackForwardNavigationGestures javaScriptEnabled domStorageEnabled />;
}

function FlowChicken({ compact = false }) {
  return (
    <View style={[styles.mascot, compact && styles.mascotCompact]} accessibilityLabel="FlowChart chicken guide">
      <View style={styles.mascotShadow} />
      <View style={styles.mascotTail}>
        <View style={styles.mascotTailFeather} />
        <View style={[styles.mascotTailFeather, styles.mascotTailFeatherTwo]} />
      </View>
      <View style={styles.mascotBody}>
        <View style={styles.mascotWing} />
        <View style={styles.mascotHead}>
          <View style={styles.mascotComb}>
            <View style={styles.mascotCombBump} />
            <View style={[styles.mascotCombBump, styles.mascotCombBumpTwo]} />
            <View style={[styles.mascotCombBump, styles.mascotCombBumpThree]} />
          </View>
          <View style={styles.mascotEye} />
          <View style={styles.mascotBeak} />
          <View style={styles.mascotWattle} />
        </View>
        <View style={styles.mascotFootOne} />
        <View style={styles.mascotFootTwo} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  webStage: { flex: 1, minHeight: '100vh', backgroundColor: '#EAF0F5', alignItems: 'center' },
  webPhone: { width: 400, maxWidth: '100%', height: '100vh', overflow: 'hidden', backgroundColor: colors.soft, shadowColor: '#63748D', shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 9 }, connectionPill: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 5 }, connectionPillOnline: { backgroundColor: '#E7F6F0' }, connectionPillOffline: { backgroundColor: '#FFF0DF' }, connectionPillText: { color: colors.ink, fontSize: 10, fontWeight: '800' }, guideCorner: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.purpleSoft, alignItems: 'center', justifyContent: 'center' }, guideCornerText: { color: colors.purple, fontSize: 17, fontWeight: '900' }, logoBolt: { color: '#B9B4FF', fontSize: 24, fontWeight: '900', transform: [{ rotate: '-14deg' }], lineHeight: 23 }, logoLetters: { color: '#fff', fontSize: 9, fontWeight: '900', letterSpacing: 1, marginTop: -2 },
  darkSafe: { backgroundColor: '#172033' }, darkScroll: { backgroundColor: '#172033' }, darkPage: { backgroundColor: '#172033' }, darkSurface: { backgroundColor: '#24304A', borderColor: '#455571' }, darkText: { color: '#F4F7FC' }, darkMuted: { color: '#B7C2D4' }, darkInput: { color: '#F4F7FC', borderBottomColor: '#455571' },
  focusCard: { backgroundColor: colors.card, borderRadius: 18, padding: 16, marginBottom: 24, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, focusCopy: { flex: 1 }, focusLabel: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.2 }, focusTitle: { color: colors.ink, fontSize: 31, fontWeight: '800', marginTop: 4 }, focusButtons: { alignItems: 'flex-end', marginLeft: 12 }, focusButton: { backgroundColor: colors.purple, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 13 }, focusButtonText: { color: '#fff', fontWeight: '800', fontSize: 12 }, focusReset: { paddingVertical: 5, paddingHorizontal: 8 }, focusResetText: { color: colors.muted, fontWeight: '700', fontSize: 11 }, searchCard: { backgroundColor: colors.card, borderRadius: 18, padding: 15, marginBottom: 22, borderWidth: 1, borderColor: colors.line }, websiteRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 15, padding: 11, marginBottom: 8, borderWidth: 1, borderColor: colors.line }, secondaryButton: { borderWidth: 1, borderColor: colors.purple, borderRadius: 13, alignItems: 'center', padding: 13, marginTop: 4 }, secondaryText: { color: colors.purple, fontSize: 14, fontWeight: '800' }, browserToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }, browserBack: { paddingVertical: 6, paddingRight: 8 }, browserBackText: { color: colors.purple, fontSize: 13, fontWeight: '800' }, browserTitle: { color: colors.ink, fontWeight: '800', fontSize: 15 }, browserSpacer: { width: 64 }, browserTabRow: { gap: 7, paddingBottom: 10 }, browserTab: { maxWidth: 145, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.soft, borderWidth: 1, borderColor: colors.line, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 10, gap: 7 }, browserTabActive: { backgroundColor: colors.purpleSoft, borderColor: colors.purple }, browserTabText: { color: colors.muted, fontSize: 11, fontWeight: '700', maxWidth: 105 }, browserTabTextActive: { color: colors.purple }, browserClose: { color: colors.muted, fontSize: 17, lineHeight: 15 }, browserFrameWrap: { flex: 1, minHeight: 440, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 15, overflow: 'hidden', paddingBottom: 9 }, browserFrame: { width: '100%', height: 390, borderWidth: 0, backgroundColor: '#fff' }, browserNote: { color: colors.muted, fontSize: 10, lineHeight: 15, paddingHorizontal: 10, paddingTop: 8 },
  aiButtonRow: { flexDirection: 'row', gap: 8 }, timePickerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 10, marginBottom: 4 }, timeWheel: { flex: 1, alignItems: 'center' }, timeWheelLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', marginBottom: 4 }, timeWheelTouch: { alignItems: 'center', minWidth: 88, paddingVertical: 4 }, timeWheelNeighbor: { color: colors.muted, fontSize: 12, paddingVertical: 3 }, timeWheelValue: { backgroundColor: colors.purpleSoft, borderWidth: 1, borderColor: colors.purple, borderRadius: 12, minWidth: 72, alignItems: 'center', paddingVertical: 9 }, timeWheelValueText: { color: colors.purple, fontSize: 22, fontWeight: '900' }, timeWheelHint: { color: colors.muted, fontSize: 9, marginTop: 4 }, timeColon: { color: colors.ink, fontSize: 22, fontWeight: '900', marginTop: 17 }, selectedTime: { color: colors.purple, textAlign: 'center', fontSize: 12, fontWeight: '800', marginTop: 4 }, photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }, photoWrap: { position: 'relative' }, photoThumb: { width: 64, height: 64, borderRadius: 10 }, photoRemove: { position: 'absolute', right: -5, top: -8, color: '#fff', backgroundColor: '#D85858', borderRadius: 10, width: 20, height: 20, textAlign: 'center', fontSize: 16, lineHeight: 18 }, connectedSummary: { color: colors.green, fontSize: 13, fontWeight: '800', marginTop: 12 }, modalShade: { flex: 1, backgroundColor: 'rgba(20, 24, 45, 0.45)', justifyContent: 'flex-end' }, modalCard: { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22 }, pickerRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.line }, pickerIcon: { color: colors.purple, fontSize: 22, width: 32 }, guideStep: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: 16, padding: 15, marginTop: 11, borderWidth: 1, borderColor: colors.line }, guideNumber: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.purple, color: '#fff', textAlign: 'center', paddingTop: 5, fontWeight: '900', marginRight: 12 }, guideCopy: { flex: 1 }, guideTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' }, guideText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  dateButton: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: 11 }, dateButtonText: { color: colors.ink, fontSize: 14, fontWeight: '700' }, dateButtonIcon: { color: colors.purple, fontSize: 17 }, datePicker: { backgroundColor: colors.soft, borderRadius: 14, padding: 10, marginTop: 8 }, datePickerTitle: { color: colors.ink, fontWeight: '800', marginBottom: 6 }, locationSuggestions: { backgroundColor: colors.soft, borderRadius: 12, marginTop: 6, overflow: 'hidden' }, locationSuggestion: { padding: 10, borderBottomWidth: 1, borderBottomColor: colors.line }, locationSuggestionText: { color: colors.ink, fontSize: 12, lineHeight: 17 },
  appRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 15, padding: 11, marginBottom: 8, borderWidth: 1, borderColor: colors.line }, appIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.purpleSoft, alignItems: 'center', justifyContent: 'center', marginRight: 10 }, appIconText: { color: colors.purple, fontSize: 11, fontWeight: '900' }, appCopy: { flex: 1 }, appName: { color: colors.ink, fontWeight: '800', fontSize: 14 }, appStatus: { color: colors.muted, fontSize: 11, marginTop: 3 }, connectButton: { backgroundColor: colors.purple, borderRadius: 9, paddingVertical: 7, paddingHorizontal: 9 }, connectedButton: { backgroundColor: colors.green }, connectText: { color: '#fff', fontSize: 10, fontWeight: '800' }, connectedText: { color: '#fff' }, welcomeCard: { backgroundColor: colors.card, borderRadius: 24, padding: 24, margin: 20 }, chicken: { fontSize: 54, textAlign: 'center', marginBottom: 8 }, welcomeTitle: { color: colors.ink, fontSize: 22, fontWeight: '900', textAlign: 'center' }, welcomeText: { color: colors.muted, lineHeight: 20, textAlign: 'center', marginTop: 8, marginBottom: 14 }, welcomeStep: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  guideProgress: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.4, textAlign: 'center', marginTop: 3 }, guideDots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 3 }, guideDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.line }, guideDotActive: { width: 20, backgroundColor: colors.purple }, guideSkip: { alignItems: 'center', paddingVertical: 10 }, guideSkipText: { color: colors.muted, fontSize: 12, fontWeight: '700' }, mascot: { width: 124, height: 112, alignSelf: 'center', marginBottom: 4, position: 'relative' }, mascotShadow: { position: 'absolute', width: 78, height: 13, borderRadius: 20, backgroundColor: '#DCE5EC', left: 23, bottom: 4 }, mascotBody: { position: 'absolute', width: 78, height: 70, borderRadius: 38, backgroundColor: '#FFFDF7', borderWidth: 2, borderColor: '#E8DDBD', left: 22, top: 28 }, mascotHead: { position: 'absolute', width: 58, height: 55, borderRadius: 30, backgroundColor: '#FFFDF7', borderWidth: 2, borderColor: '#E8DDBD', left: 35, top: 4 }, mascotWing: { position: 'absolute', width: 31, height: 41, borderRadius: 20, backgroundColor: '#F3E7C8', borderWidth: 2, borderColor: '#E2D1A9', left: -5, top: 20, transform: [{ rotate: '18deg' }] }, mascotComb: { position: 'absolute', left: 17, top: -14, flexDirection: 'row', gap: 1 }, mascotCombBump: { width: 14, height: 18, borderRadius: 9, backgroundColor: '#E98278' }, mascotCombBumpTwo: { marginTop: -5 }, mascotCombBumpThree: { marginTop: -2 }, mascotEye: { position: 'absolute', width: 7, height: 7, borderRadius: 4, backgroundColor: '#34445F', right: 15, top: 22 }, mascotBeak: { position: 'absolute', width: 0, height: 0, borderTopWidth: 7, borderBottomWidth: 7, borderLeftWidth: 14, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: '#E8AA5B', right: -9, top: 28 }, mascotWattle: { position: 'absolute', width: 9, height: 13, borderRadius: 7, backgroundColor: '#E98278', right: 10, bottom: -9 }, mascotTail: { position: 'absolute', left: 9, top: 48, width: 29, height: 42, zIndex: 0 }, mascotTailFeather: { position: 'absolute', width: 19, height: 37, borderRadius: 15, backgroundColor: '#F3E7C8', borderWidth: 2, borderColor: '#E2D1A9', transform: [{ rotate: '-35deg' }] }, mascotTailFeatherTwo: { transform: [{ rotate: '32deg' }], left: 11, top: 2 }, mascotFootOne: { position: 'absolute', width: 16, height: 5, borderRadius: 5, backgroundColor: '#E8AA5B', bottom: -4, left: 17 }, mascotFootTwo: { position: 'absolute', width: 16, height: 5, borderRadius: 5, backgroundColor: '#E8AA5B', bottom: -4, right: 12 },
  calendarToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }, todayButton: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 10 }, todayText: { color: colors.ink, fontSize: 12, fontWeight: '800' }, navText: { color: colors.ink, fontSize: 28, lineHeight: 28, paddingHorizontal: 4 }, calendarTitle: { color: colors.ink, fontWeight: '800', fontSize: 14 }, modeRow: { flexDirection: 'row', backgroundColor: colors.card, borderRadius: 12, padding: 3, marginBottom: 12 }, modeButton: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9 }, modeButtonActive: { backgroundColor: colors.ink }, modeText: { color: colors.muted, fontWeight: '800', fontSize: 12 }, modeTextActive: { color: '#fff' }, miniCalendar: { backgroundColor: colors.card, borderRadius: 16, padding: 13, marginBottom: 14, borderWidth: 1, borderColor: colors.line }, miniTitle: { color: colors.ink, fontWeight: '800', marginBottom: 8 }, miniGrid: { flexDirection: 'row', flexWrap: 'wrap' }, miniDay: { width: '14.285%', alignItems: 'center', paddingVertical: 5, borderRadius: 12 }, miniDayText: { color: colors.ink, fontSize: 11 }, miniMuted: { opacity: 0.35 }, miniSelected: { backgroundColor: colors.purple }, miniSelectedText: { color: '#fff', fontWeight: '800' }, weekGrid: { backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, marginBottom: 14 }, weekHeader: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: 8 }, timeHeader: { width: 45, color: colors.muted, fontSize: 9, textAlign: 'center' }, weekDay: { flex: 1, color: colors.muted, fontSize: 10, textAlign: 'center', lineHeight: 15, fontWeight: '800' }, selectedWeekDay: { color: colors.purple }, timeRow: { flexDirection: 'row', minHeight: 42, borderBottomWidth: 1, borderBottomColor: colors.line }, timeLabel: { width: 45, color: colors.muted, fontSize: 9, textAlign: 'center', paddingTop: 9 }, timeCell: { flex: 1, borderLeftWidth: 1, borderLeftColor: colors.line, padding: 2 }, holidayChip: { backgroundColor: colors.green, color: '#fff', borderRadius: 5, fontSize: 8, padding: 3, overflow: 'hidden' }, calendarEvent: { backgroundColor: colors.purpleSoft, borderRadius: 5, padding: 4, marginTop: 2 }, calendarEventText: { color: colors.ink, fontSize: 8, fontWeight: '700' }, mapHint: { color: colors.purple, fontSize: 8, fontWeight: '800' }, monthGrid: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: colors.card, borderRadius: 16, padding: 5, borderWidth: 1, borderColor: colors.line, marginBottom: 14 }, monthWeekday: { width: '14.285%', color: colors.muted, fontSize: 9, fontWeight: '800', textAlign: 'center', paddingVertical: 6 }, monthCell: { width: '14.285%', minHeight: 62, borderTopWidth: 1, borderRightWidth: 1, borderColor: colors.line, padding: 4 }, monthSelected: { backgroundColor: colors.purpleSoft }, monthDate: { color: colors.ink, fontSize: 11, fontWeight: '800' }, monthHoliday: { color: colors.green, fontSize: 7, marginTop: 2 }, monthEvent: { backgroundColor: colors.purple, borderRadius: 3, paddingHorizontal: 3, marginTop: 3 }, monthEventText: { color: '#fff', fontSize: 7 }, holidayPanel: { backgroundColor: '#EFF8F4', borderRadius: 16, padding: 15, marginBottom: 18 }, holidayLine: { color: '#43836D', fontSize: 12, paddingTop: 7 }, mapButton: { backgroundColor: colors.purpleSoft, borderRadius: 8, paddingVertical: 5, paddingHorizontal: 7, marginLeft: 6 }, mapButtonText: { color: colors.purple, fontSize: 9, fontWeight: '800' },
  safe: { flex: 1, backgroundColor: colors.soft }, flex: { flex: 1 }, page: { padding: 22, paddingBottom: 130 }, headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }, eyebrow: { color: colors.purple, fontSize: 12, fontWeight: '800', letterSpacing: 2 }, title: { color: colors.ink, fontSize: 27, fontWeight: '800', marginTop: 6, maxWidth: 280 }, avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }, avatarText: { color: '#fff', fontSize: 18, fontWeight: '800' }, heroCard: { backgroundColor: colors.ink, borderRadius: 24, padding: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 26 }, heroCopy: { flex: 1 }, heroKicker: { color: '#DCE5FF', fontSize: 11, fontWeight: '800', letterSpacing: 1.4 }, heroTitle: { color: '#fff', fontSize: 23, fontWeight: '800', marginTop: 7 }, heroText: { color: '#D6DEEC', fontSize: 13, marginTop: 7, lineHeight: 19 }, progressRing: { width: 72, height: 72, borderRadius: 36, borderWidth: 7, borderColor: colors.purple, alignItems: 'center', justifyContent: 'center', marginLeft: 14 }, progressText: { color: '#fff', fontWeight: '800', fontSize: 15 }, sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800', marginBottom: 12, marginTop: 4 }, count: { color: colors.muted, fontSize: 13, marginBottom: 12 }, addCard: { backgroundColor: colors.card, borderRadius: 18, padding: 15, marginBottom: 25, borderWidth: 1, borderColor: colors.line }, input: { color: colors.ink, borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: 10, fontSize: 15 }, dueInput: { fontSize: 13, marginTop: 4 }, questionInput: { minHeight: 100, textAlignVertical: 'top', borderBottomWidth: 0 }, fieldLabel: { color: colors.muted, fontSize: 12, fontWeight: '700', marginTop: 14, marginBottom: 7 }, chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { paddingVertical: 8, paddingHorizontal: 11, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.soft }, chipActive: { backgroundColor: colors.purpleSoft, borderColor: colors.purple }, chipText: { color: colors.muted, fontSize: 12, fontWeight: '700' }, chipTextActive: { color: colors.purple }, primaryButton: { backgroundColor: colors.purple, borderRadius: 13, alignItems: 'center', padding: 14, marginTop: 14 }, voiceButton: { backgroundColor: colors.purpleSoft, borderRadius: 13, alignItems: 'center', padding: 12, marginTop: 12 }, voiceButtonActive: { backgroundColor: '#FCEBED' }, voiceText: { color: colors.purple, fontSize: 13, fontWeight: '800' }, disabledButton: { opacity: 0.55 }, primaryText: { color: '#fff', fontSize: 15, fontWeight: '800' }, emptyCard: { backgroundColor: colors.card, borderRadius: 18, padding: 25, alignItems: 'center', borderWidth: 1, borderColor: colors.line }, emptyIcon: { color: colors.purple, fontSize: 26 }, emptyTitle: { color: colors.ink, fontWeight: '800', fontSize: 16, marginTop: 10 }, emptyText: { color: colors.muted, textAlign: 'center', lineHeight: 20, marginTop: 6 }, taskCard: { backgroundColor: colors.card, borderRadius: 17, padding: 16, marginBottom: 10, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.line }, taskDone: { opacity: 0.62 }, check: { width: 25, height: 25, borderRadius: 9, borderWidth: 2, borderColor: '#D8DDE7', alignItems: 'center', justifyContent: 'center', marginRight: 12 }, checkDone: { backgroundColor: colors.green, borderColor: colors.green }, checkText: { color: '#fff', fontWeight: '900' }, taskCopy: { flex: 1 }, taskTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' }, taskTitleDone: { textDecorationLine: 'line-through' }, taskDue: { color: colors.muted, marginTop: 4, fontSize: 12 }, chevron: { color: colors.muted, fontSize: 25, marginLeft: 8 }, differenceCard: { backgroundColor: colors.purpleSoft, borderRadius: 18, padding: 18, marginTop: 20 }, differenceLabel: { color: colors.purple, fontWeight: '800', fontSize: 10, letterSpacing: 1.2 }, differenceTitle: { color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 8 }, differenceText: { color: colors.muted, lineHeight: 20, marginTop: 7 }, dayCard: { backgroundColor: colors.card, borderRadius: 18, padding: 16, marginBottom: 11, borderWidth: 1, borderColor: colors.line }, dayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }, dayTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' }, dayCount: { color: colors.purple, fontSize: 12, fontWeight: '700' }, eventRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line }, timePill: { backgroundColor: colors.purpleSoft, borderRadius: 9, paddingVertical: 7, paddingHorizontal: 8, marginRight: 10 }, timeText: { color: colors.purple, fontSize: 11, fontWeight: '800' }, eventCopy: { flex: 1 }, eventTitle: { color: colors.ink, fontWeight: '700', fontSize: 14 }, eventRepeat: { color: colors.muted, fontSize: 11, marginTop: 3 }, openDay: { color: colors.muted, fontSize: 13 }, aiIntro: { backgroundColor: colors.purpleSoft, borderRadius: 22, padding: 21, marginBottom: 25 }, aiBadge: { color: colors.purple, fontWeight: '800', letterSpacing: 1.2, fontSize: 11 }, aiTitle: { color: colors.ink, fontWeight: '800', fontSize: 25, marginTop: 8 }, aiText: { color: colors.muted, lineHeight: 21, marginTop: 8, fontSize: 14 }, answerCard: { backgroundColor: colors.card, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: colors.purple, marginBottom: 14 }, answerLabel: { color: colors.purple, fontWeight: '800', fontSize: 10, letterSpacing: 1.2 }, answerText: { color: colors.ink, fontSize: 15, lineHeight: 23, marginTop: 10 }, tipCard: { backgroundColor: colors.card, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: colors.line, marginBottom: 14 }, tipTitle: { color: colors.ink, fontWeight: '800', fontSize: 15 }, tipText: { color: colors.muted, lineHeight: 20, marginTop: 7 }, safetyCard: { backgroundColor: '#FFF7EE', borderRadius: 16, padding: 16, marginBottom: 22 }, safetyTitle: { color: colors.orange, fontWeight: '800' }, safetyText: { color: '#9A7652', lineHeight: 19, marginTop: 6, fontSize: 13 }, inputStandalone: { backgroundColor: colors.card, color: colors.ink, borderWidth: 1, borderColor: colors.line, borderRadius: 13, padding: 13, fontSize: 14 }, helperHint: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 7 }, messagesCard: { backgroundColor: colors.card, borderRadius: 22, padding: 24, alignItems: 'center', marginTop: 30 }, messageIcon: { color: colors.purple, fontSize: 38, marginBottom: 10 }, tabBar: { position: 'absolute', left: 12, right: 12, bottom: 18, height: 72, backgroundColor: colors.card, borderRadius: 22, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', borderWidth: 1, borderColor: colors.line }, tabButton: { alignItems: 'center', justifyContent: 'center', minWidth: 58, flex: 1 }, tabIcon: { color: colors.muted, fontSize: 20, marginBottom: 4 }, tabLabel: { color: colors.muted, fontSize: 9, fontWeight: '700' }, tabActive: { color: colors.purple },
  guideOverlay: { position: 'absolute', left: 0, right: 0, bottom: 100, alignItems: 'center', paddingHorizontal: 14, zIndex: 20 }, guideCoach: { width: '100%', maxWidth: 370, backgroundColor: colors.card, borderRadius: 20, padding: 13, borderWidth: 1, borderColor: colors.line, shadowColor: colors.ink, shadowOpacity: 0.14, shadowRadius: 16, shadowOffset: { width: 0, height: 5 } }, guideCoachHeader: { flexDirection: 'row', alignItems: 'center' }, guideCoachCopy: { flex: 1, marginLeft: 7 }, guideCoachTitle: { color: colors.ink, fontSize: 16, fontWeight: '900', marginTop: 2 }, guideCoachText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 7 }, guideCoachActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }, guideHintButton: { paddingVertical: 5, paddingHorizontal: 6 }, guideHintText: { color: colors.muted, fontSize: 11, fontWeight: '700' }, guideWaiting: { color: colors.purple, fontSize: 11, fontWeight: '800' }, mascotCompact: { transform: [{ scale: 0.48 }], width: 58, height: 54, marginLeft: -28, marginRight: -28, marginTop: -26, marginBottom: -25 },
});
