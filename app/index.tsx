import { MaterialCommunityIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import * as SplashScreen from "expo-splash-screen"; // 🚀 Terminale: npx expo install expo-splash-screen
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  Easing,
  Keyboard,
  LayoutAnimation,
  Modal,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
SplashScreen.preventAutoHideAsync();

const { width, height } = Dimensions.get("window");

// Açılış ekranını kilitli tut

const ChargingBackground = ({ isDark }: { isDark: boolean }) => {
  const slideAnim = useRef(new Animated.Value(-300)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const startAnimations = () => {
      Animated.loop(
        Animated.timing(slideAnim, {
          toValue: height + 300,
          duration: 4000,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ).start();
      Animated.loop(
        Animated.sequence([
          Animated.timing(shakeAnim, {
            toValue: 1,
            duration: 100,
            useNativeDriver: true,
          }),
          Animated.timing(shakeAnim, {
            toValue: -1,
            duration: 100,
            useNativeDriver: true,
          }),
          Animated.delay(1800),
        ]),
      ).start();
    };
    startAnimations();
    return () => {
      slideAnim.stopAnimation();
      shakeAnim.stopAnimation();
    };
  }, []);

  const iconColor = isDark ? "#00ff88" : "#16a34a";
  const gradientColors = isDark
    ? ["#020617", "#064e3b", "#020617"]
    : ["#e2e8f0", "#f1f5f9", "#e2e8f0"];

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={["#020617", "#1e293b"]} // Değişken yerine direkt dizi vererek dene
        style={StyleSheet.absoluteFill}
      />{" "}
      <View style={[StyleSheet.absoluteFill, { alignItems: "center" }]}>
        <Animated.View
          style={{
            opacity: isDark ? 0.18 : 0.08,
            transform: [
              { translateY: slideAnim },
              {
                translateX: shakeAnim.interpolate({
                  inputRange: [-1, 1],
                  outputRange: [-4, 4],
                }),
              },
              { scale: 1.3 },
            ],
          }}
        >
          <MaterialCommunityIcons
            name="lightning-bolt"
            size={width * 1.1}
            color={iconColor}
          />
        </Animated.View>
      </View>
    </View>
  );
};

export default function App() {
  const [appIsReady, setAppIsReady] = useState(false);
  const [activeTab, setActiveTab] = useState<"dash" | "analiz" | "garaj">(
    "dash",
  );
  const [showHub, setShowHub] = useState(false);
  const [showSim, setShowSim] = useState(false);
  const [isDark, setIsDark] = useState(true);
  const [unit, setUnit] = useState<"km" | "mi">("km");
  const [expandedWeeks, setExpandedWeeks] = useState<string[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [history, setHistory] = useState<any[]>([]);

  const [pName, setPName] = useState("");
  const [pNomV, setPNomV] = useState("");
  const [pFullV, setPFullV] = useState("");
  const [pCutoffV, setPCutoffV] = useState("");
  const [inputV, setInputV] = useState("");
  const [inputKM, setInputKM] = useState("");
  const [inputSpeed, setInputSpeed] = useState("");

  useEffect(() => {
    async function prepare() {
      try {
        await loadData();
        // UI hazırlığı için milisaniyelik güvenli bekleme
        await new Promise((resolve) => setTimeout(resolve, 500));
      } catch (e) {
        console.warn(e);
      } finally {
        setAppIsReady(true);
      }
    }
    prepare();
  }, []);

  const onLayoutRootView = useCallback(async () => {
    if (appIsReady) {
      await SplashScreen.hideAsync();
    }
  }, [appIsReady]);

  const loadData = async () => {
    const savedProfiles = await AsyncStorage.getItem("@profiles");
    const savedActiveId = await AsyncStorage.getItem("@active_profile_id");
    const savedHistory = await AsyncStorage.getItem("@ride_history");
    const savedTheme = await AsyncStorage.getItem("@theme");
    const savedUnit = await AsyncStorage.getItem("@unit");
    if (savedProfiles) setProfiles(JSON.parse(savedProfiles));
    if (savedActiveId) setActiveProfileId(savedActiveId);
    if (savedHistory) setHistory(JSON.parse(savedHistory));
    if (savedTheme) setIsDark(savedTheme === "dark");
    if (savedUnit) setUnit(savedUnit as "km" | "mi");
  };

  const activeProfile = profiles.find((p) => p.id === activeProfileId);
  const theme = isDark ? darkStyles : lightStyles;

  const getSimulatedData = (targetSpeed: number) => {
    if (!activeProfile) return { cons: "0", range: "0" };
    const currentV = parseFloat(inputV) || activeProfile.fullV;
    const usableV =
      currentV - (activeProfile.cutoffV || activeProfile.nominalV - 8);
    if (usableV <= 0) return { cons: "0", range: "0" };

    const profileHistory = history.filter(
      (h) => h.profileId === activeProfileId && h.tüketim > 0,
    );
    let refCons = 0.35;
    let refSpeed = 35;
    if (profileHistory.length > 0) {
      const recentData = profileHistory.slice(0, 10);
      refCons =
        recentData.reduce((acc, curr) => acc + curr.tüketim, 0) /
        recentData.length;
      refSpeed =
        recentData.reduce((acc, curr) => acc + (curr.speed || 35), 0) /
        recentData.length;
    }
    const speedRatio = targetSpeed / refSpeed;
    const simulatedCons = refCons * Math.pow(speedRatio, 1.5);
    const safeRange = (usableV / (simulatedCons || 0.01)) * 0.9;
    return { cons: simulatedCons.toFixed(2), range: safeRange.toFixed(1) };
  };

  const handleFullCharge = () => {
    if (activeProfile) setInputV(activeProfile.fullV.toString());
  };

  const handleProcess = async () => {
    const v = parseFloat(inputV);
    const val = parseFloat(inputKM);
    const speed = parseFloat(inputSpeed) || 35;
    if (isNaN(v) || isNaN(val) || !activeProfileId) return;

    let calculatedCons = 0.35;
    const pHistory = history.filter((h) => h.profileId === activeProfileId);
    if (pHistory.length > 0) {
      const lastRecord = pHistory[0];
      const voltDiff = lastRecord.voltaj - v;
      const kmDiff = val - lastRecord.odometre;
      if (kmDiff > 0 && voltDiff > 0) calculatedCons = voltDiff / kmDiff;
      else calculatedCons = lastRecord.tüketim || 0.35;
    }
    const newRecord = {
      id: Date.now().toString(),
      profileId: activeProfileId,
      tarih: new Date().toISOString(),
      voltaj: v,
      odometre: val,
      speed,
      tüketim: calculatedCons,
    };
    const updated = [newRecord, ...history];
    setHistory(updated);
    await AsyncStorage.setItem("@ride_history", JSON.stringify(updated));
    setInputKM("");
    setInputSpeed("");
    Keyboard.dismiss();
  };

  const deleteSingleRecord = (recordId: string) => {
    Alert.alert("Sil", "Bu sürüş silinsin mi?", [
      { text: "Vazgeç" },
      {
        text: "Sil",
        style: "destructive",
        onPress: async () => {
          const updatedHistory = history.filter((item) => item.id !== recordId);
          setHistory(updatedHistory);
          await AsyncStorage.setItem(
            "@ride_history",
            JSON.stringify(updatedHistory),
          );
        },
      },
    ]);
  };

  const getGroupedHistory = () => {
    const activeHistory = history.filter(
      (h) => h.profileId === activeProfileId,
    );
    const groups: { [key: string]: any[] } = {};
    activeHistory.forEach((item) => {
      const date = new Date(item.tarih);
      const key = `${Math.ceil(date.getDate() / 7)}. Hafta (${date.toLocaleDateString("tr-TR", { month: "short" })})`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(item);
    });
    return groups;
  };

  if (!appIsReady) return null;

  return (
    <View
      style={[styles.container, { backgroundColor: theme.bg }]}
      onLayout={onLayoutRootView}
    >
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        translucent
        backgroundColor="transparent"
      />
      <ChargingBackground isDark={isDark} />

      <SafeAreaView style={{ flex: 1 }}>
        <View style={styles.header}>
          <View>
            <Text style={[styles.hSub, { color: theme.accent }]}>
              {activeProfile?.name || "GARAJA GİRİŞ YAP"}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Text style={[styles.hTitle, { color: theme.text }]}>Volt</Text>
              <Text
                style={[
                  styles.hTitle,
                  { color: theme.secondary, fontWeight: "300" },
                ]}
              >
                Range
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => setShowHub(true)}
            style={styles.hubOpenBtn}
          >
            <MaterialCommunityIcons name="cog" size={30} color={theme.accent} />
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.tabContainer,
            { borderBottomColor: theme.borderColor },
          ]}
        >
          {["dash", "analiz", "garaj"].map((t) => (
            <TouchableOpacity
              key={t}
              style={[
                styles.tab,
                activeTab === t && { borderBottomColor: theme.accent },
              ]}
              onPress={() => setActiveTab(t as any)}
            >
              <MaterialCommunityIcons
                name={
                  t === "dash"
                    ? "speedometer"
                    : t === "analiz"
                      ? "folder-zip"
                      : "garage-variant"
                }
                size={20}
                color={activeTab === t ? theme.accent : theme.subText}
              />
              <Text
                style={[
                  styles.tabText,
                  { color: activeTab === t ? theme.text : theme.subText },
                ]}
              >
                {t.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <ScrollView style={{ padding: 20 }}>
          {activeTab === "dash" && activeProfile && (
            <View>
              <View
                style={[
                  styles.glassCard,
                  {
                    backgroundColor: theme.cardBg,
                    borderColor: theme.borderColor,
                  },
                ]}
              >
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.label, { color: theme.accent }]}>
                      VOLTAJ (V)
                    </Text>
                    <TextInput
                      style={[styles.inputBig, { color: theme.text }]}
                      keyboardType="numeric"
                      value={inputV}
                      onChangeText={setInputV}
                      placeholder={activeProfile.fullV.toString()}
                      placeholderTextColor={theme.subText}
                    />
                  </View>
                  <View style={{ flex: 1, marginLeft: 15 }}>
                    <Text style={[styles.label, { color: theme.accent }]}>
                      {unit.toUpperCase()}
                    </Text>
                    <TextInput
                      style={[styles.inputBig, { color: theme.text }]}
                      keyboardType="numeric"
                      value={inputKM}
                      onChangeText={setInputKM}
                      placeholder="0.0"
                      placeholderTextColor={theme.subText}
                    />
                  </View>
                </View>
                <View style={{ marginTop: 15 }}>
                  <Text style={[styles.label, { color: theme.secondary }]}>
                    HIZ (km/h)
                  </Text>
                  <TextInput
                    style={[
                      styles.inputBig,
                      { color: theme.text, fontSize: 24 },
                    ]}
                    keyboardType="numeric"
                    value={inputSpeed}
                    onChangeText={setInputSpeed}
                    placeholder="35"
                    placeholderTextColor={theme.subText}
                  />
                </View>
                <TouchableOpacity
                  onPress={handleProcess}
                  style={[styles.mainBtn, { backgroundColor: theme.secondary }]}
                >
                  <Text style={{ color: "#000", fontWeight: "bold" }}>
                    SÜRÜŞÜ KAYDET
                  </Text>
                </TouchableOpacity>
              </View>

              <View
                style={[
                  styles.glassCard,
                  {
                    marginTop: 20,
                    borderColor: theme.accent,
                    borderLeftWidth: 6,
                    backgroundColor: theme.cardBg,
                  },
                ]}
              >
                <Text style={[styles.rangeLabel, { color: theme.text }]}>
                  GÜVENLİ TAHMİN (%-10)
                </Text>
                <View style={styles.rangeRow}>
                  <Text style={[styles.rangeValue, { color: theme.text }]}>
                    {getSimulatedData(parseFloat(inputSpeed) || 35).range}{" "}
                    <Text style={{ fontSize: 20 }}>{unit.toUpperCase()}</Text>
                  </Text>
                  <TouchableOpacity
                    onPress={handleFullCharge}
                    style={[
                      styles.chargeBtnBottom,
                      { borderColor: theme.secondary },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="battery-charging-100"
                      size={32}
                      color={theme.secondary}
                    />
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  onPress={() => setShowSim(true)}
                  style={styles.simLaunchBtn}
                >
                  <MaterialCommunityIcons
                    name="chart-bell-curve-cumulative"
                    size={18}
                    color={theme.accent}
                  />
                  <Text style={[styles.simLaunchText, { color: theme.accent }]}>
                    Menzil Tahmini
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {activeTab === "analiz" && (
            <View>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  Geçmiş
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    Alert.alert("Temizle", "Bütün geçmiş silinsin mi?", [
                      { text: "İptal" },
                      {
                        text: "Sil",
                        style: "destructive",
                        onPress: async () => {
                          const filtered = history.filter(
                            (h) => h.profileId !== activeProfileId,
                          );
                          setHistory(filtered);
                          await AsyncStorage.setItem(
                            "@ride_history",
                            JSON.stringify(filtered),
                          );
                        },
                      },
                    ]);
                  }}
                  style={[
                    styles.clearBtn,
                    { backgroundColor: "rgba(239, 68, 68, 0.1)" },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="delete-sweep"
                    size={24}
                    color="#ef4444"
                  />
                </TouchableOpacity>
              </View>
              {Object.entries(getGroupedHistory()).map(([weekKey, items]) => (
                <View key={weekKey} style={{ marginBottom: 10 }}>
                  <TouchableOpacity
                    style={[
                      styles.weekHeader,
                      {
                        backgroundColor: theme.cardBg,
                        borderColor: theme.borderColor,
                      },
                    ]}
                    onPress={() => {
                      LayoutAnimation.configureNext(
                        LayoutAnimation.Presets.easeInEaseOut,
                      );
                      setExpandedWeeks((prev) =>
                        prev.includes(weekKey)
                          ? prev.filter((w) => w !== weekKey)
                          : [...prev, weekKey],
                      );
                    }}
                  >
                    <View style={styles.row}>
                      <MaterialCommunityIcons
                        name="folder"
                        size={22}
                        color={theme.secondary}
                      />
                      <Text style={[styles.weekTitle, { color: theme.text }]}>
                        {weekKey}
                      </Text>
                    </View>
                    <MaterialCommunityIcons
                      name={
                        expandedWeeks.includes(weekKey)
                          ? "chevron-up"
                          : "chevron-down"
                      }
                      size={20}
                      color={theme.subText}
                    />
                  </TouchableOpacity>
                  {expandedWeeks.includes(weekKey) &&
                    items.map((item: any) => (
                      <TouchableOpacity
                        key={item.id}
                        onLongPress={() => deleteSingleRecord(item.id)}
                        activeOpacity={0.7}
                        style={[
                          styles.historyCard,
                          {
                            backgroundColor: theme.cardBg,
                            borderColor: theme.borderColor,
                          },
                        ]}
                      >
                        <Text style={[styles.hDate, { color: theme.subText }]}>
                          {new Date(item.tarih).toLocaleString("tr-TR")} |{" "}
                          {item.speed} km/h
                        </Text>
                        <View style={styles.row}>
                          <Text
                            style={{ color: theme.text, fontWeight: "bold" }}
                          >
                            {item.voltaj}V | {item.odometre}
                            {unit.toUpperCase()}
                          </Text>
                          <Text
                            style={{ color: theme.accent, fontWeight: "bold" }}
                          >
                            {item.tüketim.toFixed(3)} V/{unit}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                </View>
              ))}
            </View>
          )}

          {activeTab === "garaj" && (
            <View>
              <View
                style={[
                  styles.glassCard,
                  {
                    backgroundColor: theme.cardBg,
                    borderColor: theme.borderColor,
                  },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  Yeni Cihaz
                </Text>
                <TextInput
                  placeholder="İsim"
                  style={[
                    styles.fInput,
                    {
                      color: theme.text,
                      backgroundColor: isDark
                        ? "rgba(255,255,255,0.05)"
                        : "#f8fafc",
                    },
                  ]}
                  value={pName}
                  onChangeText={setPName}
                  placeholderTextColor={theme.subText}
                />
                <View style={styles.row}>
                  <TextInput
                    placeholder="Nominal V"
                    style={[
                      styles.fInput,
                      {
                        flex: 1,
                        marginRight: 5,
                        color: theme.text,
                        backgroundColor: isDark
                          ? "rgba(255,255,255,0.05)"
                          : "#f8fafc",
                      },
                    ]}
                    keyboardType="numeric"
                    value={pNomV}
                    onChangeText={setPNomV}
                    placeholderTextColor={theme.subText}
                  />
                  <TextInput
                    placeholder="Tam Dolu V"
                    style={[
                      styles.fInput,
                      {
                        flex: 1,
                        marginLeft: 5,
                        color: theme.text,
                        backgroundColor: isDark
                          ? "rgba(255,255,255,0.05)"
                          : "#f8fafc",
                      },
                    ]}
                    keyboardType="numeric"
                    value={pFullV}
                    onChangeText={setPFullV}
                    placeholderTextColor={theme.subText}
                  />
                </View>
                <TextInput
                  placeholder="Kesme V (Cutoff)"
                  style={[
                    styles.fInput,
                    {
                      color: theme.text,
                      backgroundColor: isDark
                        ? "rgba(255,255,255,0.05)"
                        : "#f8fafc",
                    },
                  ]}
                  keyboardType="numeric"
                  value={pCutoffV}
                  onChangeText={setPCutoffV}
                  placeholderTextColor={theme.subText}
                />
                <TouchableOpacity
                  onPress={async () => {
                    if (!pName || !pNomV || !pFullV || !pCutoffV) return;
                    const newProfile = {
                      id: Date.now().toString(),
                      name: pName,
                      nominalV: parseFloat(pNomV),
                      fullV: parseFloat(pFullV),
                      cutoffV: parseFloat(pCutoffV),
                    };
                    const updated = [...profiles, newProfile];
                    setProfiles(updated);
                    setActiveProfileId(newProfile.id);
                    await AsyncStorage.setItem(
                      "@profiles",
                      JSON.stringify(updated),
                    );
                    setPName("");
                    setPNomV("");
                    setPFullV("");
                    setPCutoffV("");
                    setActiveTab("dash");
                  }}
                  style={[styles.mainBtn, { backgroundColor: theme.accent }]}
                >
                  <Text style={{ color: "#000", fontWeight: "bold" }}>
                    KAYDET
                  </Text>
                </TouchableOpacity>
              </View>
              {profiles.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={[
                    styles.pItem,
                    {
                      borderColor: theme.borderColor,
                      backgroundColor: theme.cardBg,
                    },
                    activeProfileId === p.id && {
                      borderColor: theme.accent,
                      borderWidth: 2,
                    },
                  ]}
                  onPress={async () => {
                    setActiveProfileId(p.id);
                    await AsyncStorage.setItem("@active_profile_id", p.id);
                    setActiveTab("dash");
                  }}
                >
                  <View style={styles.row}>
                    <View>
                      <Text style={[styles.pItemText, { color: theme.text }]}>
                        {p.name}
                      </Text>
                      <Text style={{ color: theme.subText, fontSize: 10 }}>
                        {p.nominalV}V | {p.cutoffV}V Cutoff
                      </Text>
                    </View>
                    {activeProfileId === p.id && (
                      <MaterialCommunityIcons
                        name="check-circle"
                        size={24}
                        color={theme.accent}
                      />
                    )}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>

      <Modal visible={showHub} animationType="slide">
        <View
          style={[
            styles.hubContainer,
            { backgroundColor: isDark ? "#000" : "#f1f5f9" },
          ]}
        >
          <SafeAreaView style={{ flex: 1 }}>
            <View
              style={[
                styles.hubHeader,
                { borderBottomColor: theme.borderColor },
              ]}
            >
              <Text style={[styles.hubTitle, { color: theme.text }]}>
                VoltRange PRO
              </Text>
              <TouchableOpacity onPress={() => setShowHub(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={28}
                  color={theme.text}
                />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ padding: 20 }}>
              <View
                style={[
                  styles.hubCard,
                  {
                    backgroundColor: theme.cardBg,
                    borderColor: theme.borderColor,
                  },
                ]}
              >
                <View style={styles.row}>
                  <Text
                    style={{
                      color: theme.text,
                      fontSize: 16,
                      fontWeight: "bold",
                    }}
                  >
                    Koyu Tema
                  </Text>
                  <Switch
                    value={isDark}
                    onValueChange={async (v) => {
                      setIsDark(v);
                      await AsyncStorage.setItem(
                        "@theme",
                        v ? "dark" : "light",
                      );
                    }}
                  />
                </View>
              </View>
              <View
                style={[
                  styles.hubCard,
                  {
                    backgroundColor: theme.cardBg,
                    borderColor: theme.borderColor,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.label,
                    { color: theme.accent, marginBottom: 10 },
                  ]}
                >
                  BİRİM
                </Text>
                <View style={styles.unitToggle}>
                  {["km", "mi"].map((u) => (
                    <TouchableOpacity
                      key={u}
                      onPress={async () => {
                        setUnit(u as any);
                        await AsyncStorage.setItem("@unit", u);
                      }}
                      style={[
                        styles.unitSubBtn,
                        unit === u && { backgroundColor: theme.accent },
                      ]}
                    >
                      <Text
                        style={{
                          fontWeight: "bold",
                          color: unit === u ? "#000" : theme.subText,
                        }}
                      >
                        {u.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              <View
                style={[
                  styles.hubCard,
                  {
                    backgroundColor: theme.cardBg,
                    borderColor: theme.borderColor,
                    alignItems: "center",
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name="scooter-electric"
                  size={40}
                  color={theme.accent}
                />
                <Text
                  style={{
                    color: theme.text,
                    fontWeight: "900",
                    marginTop: 10,
                  }}
                >
                  VoltRange v5.5
                </Text>
                <View style={styles.sadBadge}>
                  <Text style={styles.sadText}>made by SAD</Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.hubDangerBtn}
                onPress={() => {
                  Alert.alert("Sıfırla", "Veriler kalıcı olarak silinecek!", [
                    { text: "İptal" },
                    {
                      text: "Sıfırla",
                      onPress: () => {
                        AsyncStorage.clear();
                        setProfiles([]);
                        setHistory([]);
                        setShowHub(false);
                      },
                    },
                  ]);
                }}
              >
                <Text style={{ color: "#ef4444", fontWeight: "bold" }}>
                  FABRİKA AYARLARINA DÖN
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>

      <Modal visible={showSim} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.simPanel,
              { backgroundColor: isDark ? "#0f172a" : "#fff" },
            ]}
          >
            <View
              style={[
                styles.hubHeader,
                { borderBottomColor: theme.borderColor },
              ]}
            >
              <View>
                <Text style={[styles.hubTitle, { color: theme.text }]}>
                  Menzil Tahmini
                </Text>
                <Text style={{ fontSize: 10, color: theme.accent }}>
                  {parseFloat(inputV) || activeProfile?.fullV}V Referans
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShowSim(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={28}
                  color={theme.text}
                />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ padding: 20 }}>
              {[15, 25, 35, 45, 60].map((s) => {
                const data = getSimulatedData(s);
                return (
                  <View
                    key={s}
                    style={[styles.simRow, { borderColor: theme.borderColor }]}
                  >
                    <View>
                      <Text
                        style={{
                          color: theme.text,
                          fontWeight: "bold",
                          fontSize: 16,
                        }}
                      >
                        {s} km/h
                      </Text>
                      <Text style={{ color: theme.accent, fontSize: 11 }}>
                        {data.cons} V/{unit}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text
                        style={{
                          color: theme.secondary,
                          fontWeight: "900",
                          fontSize: 20,
                        }}
                      >
                        {data.range}{" "}
                        <Text style={{ fontSize: 12 }}>{unit}</Text>
                      </Text>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const darkStyles = {
  bg: "#000",
  text: "#fff",
  subText: "#94a3b8",
  accent: "#00ff88",
  secondary: "#fde047",
  cardBg: "rgba(255,255,255,0.06)",
  borderColor: "rgba(255,255,255,0.1)",
};
const lightStyles = {
  bg: "#f1f5f9",
  text: "#0f172a",
  subText: "#64748b",
  accent: "#16a34a",
  secondary: "#ca8a04",
  cardBg: "#ffffff",
  borderColor: "#d1d5db",
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    padding: 25,
    paddingTop: 50,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  hSub: { fontWeight: "bold", fontSize: 11, textTransform: "uppercase" },
  hTitle: { fontSize: 26, fontWeight: "900" },
  hubOpenBtn: { padding: 10 },
  tabContainer: { flexDirection: "row", borderBottomWidth: 1 },
  tab: {
    flex: 1,
    padding: 15,
    alignItems: "center",
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  tabText: { fontWeight: "bold", fontSize: 10, marginTop: 4 },
  glassCard: { borderRadius: 28, padding: 22, borderWidth: 1, elevation: 4 },
  label: { fontSize: 11, fontWeight: "bold", marginBottom: 5 },
  inputBig: { fontSize: 32, fontWeight: "bold", paddingVertical: 5 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  mainBtn: {
    padding: 18,
    borderRadius: 18,
    alignItems: "center",
    marginTop: 15,
  },
  rangeLabel: {
    fontSize: 12,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 5,
  },
  rangeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rangeValue: { fontSize: 54, fontWeight: "900" },
  chargeBtnBottom: {
    padding: 12,
    borderRadius: 15,
    borderWidth: 1,
    backgroundColor: "rgba(202, 138, 4, 0.1)",
  },
  simLaunchBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 15,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(128,128,128,0.1)",
  },
  simLaunchText: { fontSize: 12, fontWeight: "bold", marginLeft: 8 },
  fInput: {
    padding: 15,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.05)",
  },
  pItem: { padding: 18, borderRadius: 20, marginBottom: 10, borderWidth: 1 },
  pItemText: { fontSize: 16, fontWeight: "bold" },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
  },
  sectionTitle: { fontSize: 18, fontWeight: "bold" },
  clearBtn: { padding: 8, borderRadius: 12 },
  weekHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
  },
  weekTitle: { fontSize: 14, fontWeight: "bold", marginLeft: 12 },
  historyCard: { borderRadius: 15, padding: 15, marginTop: 8, borderWidth: 1 },
  hDate: { fontSize: 10, marginBottom: 4 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.85)",
    justifyContent: "flex-end",
  },
  simPanel: {
    height: height * 0.7,
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    paddingBottom: 40,
  },
  simRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 18,
    borderBottomWidth: 1,
  },
  hubContainer: { flex: 1 },
  hubHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 25,
    borderBottomWidth: 1,
  },
  hubTitle: { fontSize: 20, fontWeight: "900" },
  hubCard: { padding: 20, borderRadius: 24, marginBottom: 15, borderWidth: 1 },
  unitToggle: {
    flexDirection: "row",
    backgroundColor: "rgba(128,128,128,0.1)",
    borderRadius: 12,
    padding: 4,
  },
  unitSubBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    borderRadius: 10,
  },
  sadBadge: {
    backgroundColor: "#00ff88",
    paddingHorizontal: 15,
    paddingVertical: 5,
    borderRadius: 20,
    marginTop: 15,
  },
  sadText: { color: "#000", fontWeight: "bold", fontSize: 12 },
  hubDangerBtn: { padding: 20, alignItems: "center", marginTop: 10 },
});
