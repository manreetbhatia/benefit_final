import { useEffect, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { Reveal } from "./src/Reveal";
import { navy, useLedgerFonts } from "./src/theme";

import { AccountScreen } from "./src/AccountScreen";
import { currentAccount, logout, saveCards, type Account } from "./src/accounts";
import { CardCheck } from "./src/CardCheck";
import { PurchasesScreen } from "./src/PurchasesScreen";
import { ResultView } from "./src/ResultView";
import {
  BENEFITS,
  availableCards,
  cardKey,
  money,
  PURCHASE_KINDS,
  type CardChoice,
  type Comparison,
} from "./src/compare";
import { compareOnServer } from "./src/compareRemote";
import { Dropdown } from "./src/Dropdown";
import { serviceUrls } from "./src/apiHost";
import { identifyErrorMessage, identifyItem, UNREACHABLE_API } from "./src/identify";
import { styles } from "./src/styles";
import { TextField } from "./src/TextField";
import { mergeSpokenPrompt } from "./src/spokenPrompt";
import { transcribeSpeech } from "./src/transcribe";
import { discardRecording, startRecording, stopRecording } from "./src/voiceRecord";

const CARDS = availableCards();
const KNOWN_KINDS = new Set(PURCHASE_KINDS.map((option) => option.value));
const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  quality: 0.45,
  base64: true,
  allowsEditing: false,
};

async function openPicker(source: "camera" | "library"): Promise<ImagePicker.ImagePickerResult> {
  if (Platform.OS !== "web") {
    const permission =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      throw new Error(
        source === "camera" ? "Camera permission is required." : "Photo library permission is required.",
      );
    }
  }
  if (source === "camera") {
    return ImagePicker.launchCameraAsync({
      ...PICKER_OPTIONS,
      cameraType: ImagePicker.CameraType.back,
    });
  }
  return ImagePicker.launchImageLibraryAsync({
    ...PICKER_OPTIONS,
    allowsMultipleSelection: false,
    selectionLimit: 1,
  });
}

async function identifyAgainstApi(imageBase64: string) {
  const urls = serviceUrls();
  let lastError: unknown = new Error(UNREACHABLE_API);
  for (const url of urls) {
    try {
      return await identifyItem(imageBase64, url);
    } catch (error) {
      lastError = error;
      if (identifyErrorMessage(error) !== UNREACHABLE_API) {
        throw error;
      }
    }
  }
  throw lastError;
}

function pickerErrorMessage(source: "camera" | "library", error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/unavailab|not available|not supported|nativemodule/i.test(message)) {
    return "Open BenefitScope in Expo Go on your phone so the camera and gallery can open.";
  }
  if (message.trim()) {
    return message;
  }
  return source === "camera" ? "Could not open the camera." : "Could not open the photo library.";
}

type Tab = "cards" | "compare" | "purchases" | "rules";

function labelOf(card: CardChoice): string {
  return `${card.issuer} ${card.card_name}`;
}

function benefitLines(card: CardChoice): string[] {
  return BENEFITS.filter((benefit) => benefit.issuer === card.issuer && benefit.card_name === card.card_name).map(
    (benefit) => {
      const name = benefit.benefit_type.replaceAll("_", " ");
      if (benefit.benefit_type === "trip_delay_insurance") {
        return `${name}: starts at ${benefit.delay_threshold_hours} hours, up to ${money(benefit.max_coverage_amount)} per trip.`;
      }
      const yearly = benefit.max_annual_amount ? `${money(benefit.max_annual_amount)} per year` : "no yearly cap stated";
      return `${name}: ${benefit.coverage_window_days} days, up to ${money(benefit.max_coverage_amount)} per item, ${yearly}.`;
    },
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useLedgerFonts();
  const [ready, setReady] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [tab, setTab] = useState<Tab>("compare");
  const [selected, setSelected] = useState<string[]>([]);
  const [prompt, setPrompt] = useState("");
  const [kind, setKind] = useState("");
  const [price, setPrice] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [identifyBusy, setIdentifyBusy] = useState(false);
  const [identifyError, setIdentifyError] = useState("");
  const [result, setResult] = useState<Comparison | null>(null);
  const [warning, setWarning] = useState("");
  const [compareBusy, setCompareBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceError, setVoiceError] = useState("");

  useEffect(() => {
    currentAccount()
      .then((saved) => {
        if (saved) {
          signIn(saved);
        }
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  function signIn(next: Account) {
    setAccount(next);
    setSelected(next.cards);
  }

  function onLogout() {
    logout().catch(() => undefined);
    setAccount(null);
    setSelected([]);
    setResult(null);
    setWarning("");
    setPhotoUri(null);
    setIdentifyError("");
    setVoiceError("");
    setListening(false);
    discardRecording();
    setTab("compare");
  }

  function toggle(card: CardChoice) {
    if (!account) {
      return;
    }
    const key = cardKey(card.issuer, card.card_name);
    const next = selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key];
    setSelected(next);
    saveCards(account.username, next).catch(() => undefined);
  }

  async function onVoice() {
    if (listening) {
      setListening(false);
      setVoiceBusy(true);
      setVoiceError("");
      try {
        const clip = await stopRecording();
        const spoken = await transcribeSpeech(clip.base64, clip.mime);
        setPrompt((current) => mergeSpokenPrompt(current, spoken));
      } catch (error) {
        setVoiceError(identifyErrorMessage(error));
      } finally {
        setVoiceBusy(false);
      }
      return;
    }
    try {
      await startRecording();
      setListening(true);
      setVoiceError("");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error ?? "");
      if (/unavailab|not available|not supported|nativemodule/i.test(message)) {
        setVoiceError("Open BenefitScope in Expo Go on your phone to speak a description.");
        return;
      }
      setVoiceError(identifyErrorMessage(error));
    }
  }

  async function onPickPhoto(source: "camera" | "library") {
    setIdentifyError("");
    try {
      const picked = await openPicker(source);
      if (picked.canceled) {
        return;
      }
      const asset = picked.assets[0];
      if (!asset?.base64) {
        setIdentifyError("Could not read that photo.");
        return;
      }
      setPhotoUri(asset.uri);
      setIdentifyBusy(true);
      try {
        const hit = await identifyAgainstApi(asset.base64);
        if (!hit.found) {
          setIdentifyError(hit.detail);
          return;
        }
        setPrompt(hit.item);
        setKind(hit.kind && KNOWN_KINDS.has(hit.kind) ? hit.kind : "");
      } catch (error) {
        setIdentifyError(identifyErrorMessage(error));
      } finally {
        setIdentifyBusy(false);
      }
    } catch (error) {
      setIdentifyError(pickerErrorMessage(source, error));
    }
  }

  async function onCompare() {
    if (!prompt.trim()) {
      setWarning("Type a purchase first.");
      setResult(null);
      return;
    }
    const chosen = CARDS.filter((card) => selected.includes(cardKey(card.issuer, card.card_name)));
    if (!chosen.length) {
      setWarning("Choose at least one card.");
      setResult(null);
      return;
    }
    let amount: number | null = null;
    if (price.trim()) {
      const cleaned = Number(price.replace(/[$,]/g, ""));
      if (!Number.isFinite(cleaned) || cleaned <= 0) {
        setWarning("Enter the price as a number, or leave it blank.");
        setResult(null);
        return;
      }
      amount = cleaned;
    }
    setWarning("");
    setCompareBusy(true);
    try {
      setResult(await compareOnServer(prompt, chosen, amount, kind || null));
    } catch (error) {
      setResult(null);
      setWarning(identifyErrorMessage(error));
    } finally {
      setCompareBusy(false);
    }
  }

  const chosenCards = CARDS.filter((card) => selected.includes(cardKey(card.issuer, card.card_name)));

  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: navy }} />;
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Masthead name={account?.name ?? null} onLogout={onLogout} />
        {!ready ? null : !account ? (
          <Reveal motionKey="account" style={styles.screen}>
            <AccountScreen cards={CARDS} onSignedIn={signIn} />
          </Reveal>
        ) : (
        <>
        <View style={styles.tabBar} accessibilityRole="tablist">
          <View style={styles.tabs}>
          {(
            [
              ["compare", "Compare"],
              ["purchases", "Log"],
              ["cards", "Cards"],
              ["rules", "Rules"],
            ] as const
          ).map(([id, name]) => {
            const on = tab === id;
            return (
              <Pressable
                key={id}
                accessibilityRole="tab"
                accessibilityLabel={name === "Log" ? "Purchases" : name === "Cards" ? "My cards" : name}
                aria-selected={on}
                onPress={() => setTab(id)}
                style={[styles.tab, on && styles.tabOn]}
              >
                <Text style={[styles.tabLabel, on && styles.tabLabelOn]}>{name}</Text>
              </Pressable>
            );
          })}
          </View>
        </View>
        <Reveal motionKey={tab} style={styles.screen}>
        <ScrollView style={styles.screen} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {tab === "cards" ? (
            <View>
              <Text style={styles.note}>
                {chosenCards.length} of {CARDS.length} in play. The comparison only uses these.
              </Text>
              <View style={styles.walletGrid}>
              {CARDS.map((card) => (
                <CardCheck
                  key={cardKey(card.issuer, card.card_name)}
                  issuer={card.issuer}
                  cardName={card.card_name}
                  on={selected.includes(cardKey(card.issuer, card.card_name))}
                  onPress={() => toggle(card)}
                />
              ))}
              </View>
            </View>
          ) : null}

          {tab === "purchases" ? <PurchasesScreen username={account.username} cards={chosenCards} /> : null}

          {tab === "compare" ? (
            <View>
              <View style={styles.strip}>
                <TextField
                  label="What do you want to buy"
                  value={prompt}
                  onChangeText={setPrompt}
                  multiline
                  placeholder="a television, a ring, a flight"
                />
                <View style={styles.photoRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Take a photo"
                    disabled={identifyBusy}
                    onPress={() => {
                      void onPickPhoto("camera");
                    }}
                    style={({ pressed }) => [styles.photoBtn, (pressed || identifyBusy) && styles.buttonBusy]}
                  >
                    <Text style={styles.photoBtnLabel}>Take a photo</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Choose a screenshot"
                    disabled={identifyBusy}
                    onPress={() => {
                      void onPickPhoto("library");
                    }}
                    style={({ pressed }) => [styles.photoBtn, (pressed || identifyBusy) && styles.buttonBusy]}
                  >
                    <Text style={styles.photoBtnLabel}>Choose a screenshot</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={listening ? "Stop recording" : "Speak a description"}
                    disabled={identifyBusy || voiceBusy}
                    onPress={() => {
                      void onVoice();
                    }}
                    style={({ pressed }) => [
                      styles.photoBtn,
                      listening && styles.photoBtnListen,
                      (pressed || voiceBusy) && styles.buttonBusy,
                    ]}
                  >
                    <Text style={[styles.photoBtnLabel, listening && styles.photoBtnListenLabel]}>
                      {listening ? "Stop" : voiceBusy ? "Hearing…" : "Speak"}
                    </Text>
                  </Pressable>
                </View>
                {photoUri ? (
                  <Image source={{ uri: photoUri }} style={styles.thumb} accessibilityLabel="Last photo" />
                ) : null}
                {identifyBusy ? <Text style={styles.caption}>Looking at the photo…</Text> : null}
                {listening ? <Text style={styles.caption}>Listening… tap Stop when you are done.</Text> : null}
                {voiceBusy ? <Text style={styles.caption}>Turning that into text…</Text> : null}
                {identifyError ? <Text style={styles.warning}>{identifyError}</Text> : null}
                {voiceError ? <Text style={styles.warning}>{voiceError}</Text> : null}
                <View style={styles.dropdownRow}>
                  <Dropdown
                    label="Kind"
                    value={kind}
                    placeholder="Use the sentence"
                    options={[{ value: "", label: "Use the sentence" }, ...PURCHASE_KINDS]}
                    onChange={setKind}
                  />
                  <View style={styles.dropdownWrap}>
                    <TextField
                      label="Price"
                      value={price}
                      onChangeText={setPrice}
                      keyboardType="decimal-pad"
                      placeholder="200"
                    />
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  disabled={compareBusy}
                  onPress={() => {
                    void onCompare();
                  }}
                  style={({ pressed }) => [styles.button, (pressed || compareBusy) && styles.buttonBusy]}
                >
                  <Text style={styles.buttonLabel}>{compareBusy ? "Reading the guides…" : "Compare cards"}</Text>
                </Pressable>
                <Text style={styles.caption}>Type a description, take a photo, or tap Speak. Leave price blank if you do not know it.</Text>
              </View>
              {chosenCards.length < 2 ? (
                <Text style={styles.caption}>Turn on at least two cards in Cards, or the pick is only the one card in play.</Text>
              ) : null}
              {warning ? <Text style={styles.warning}>{warning}</Text> : null}
              {result ? <ResultView result={result} /> : null}
            </View>
          ) : null}

          {tab === "rules" ? (
            <View>
              <Text style={styles.note}>The numbers behind each yes or no, for the cards you selected.</Text>
              {chosenCards.length === 0 ? <Text style={styles.warning}>Choose a card first.</Text> : null}
              {chosenCards.map((card) => (
                <View key={cardKey(card.issuer, card.card_name)} style={styles.block}>
                  <Text style={styles.group}>{labelOf(card)}</Text>
                  {benefitLines(card).map((line) => (
                    <Text key={line} style={styles.fact}>
                      {line}
                    </Text>
                  ))}
                  {benefitLines(card).length === 0 ? (
                    <Text style={styles.fact}>No rules are stored for this card.</Text>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
        </Reveal>
        </>
        )}
      </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Masthead({ name, onLogout }: { name: string | null; onLogout: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <View style={styles.brandRow}>
        <Text style={styles.brand}>BenefitScope</Text>
        {name ? (
          <View style={styles.who}>
            <Text style={styles.whoami} numberOfLines={1}>
              {name}
            </Text>
            <Pressable accessibilityRole="button" onPress={onLogout} hitSlop={12}>
              <Text style={styles.link}>Log out</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

