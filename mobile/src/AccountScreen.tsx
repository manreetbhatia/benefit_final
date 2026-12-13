import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { USERNAME_MAX } from "./accountRules";
import { AccountError, login, signup, type Account } from "./accounts";
import { CardCheck } from "./CardCheck";
import { cardKey, type CardChoice } from "./compare";
import { styles } from "./styles";
import { TextField } from "./TextField";

type Mode = "login" | "signup";

type Props = {
  cards: CardChoice[];
  onSignedIn: (account: Account) => void;
};

export function AccountScreen({ cards, onSignedIn }: Props) {
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function switchTo(next: Mode) {
    setMode(next);
    setError("");
  }

  function toggle(key: string) {
    setChosen(chosen.includes(key) ? chosen.filter((item) => item !== key) : [...chosen, key]);
  }

  async function submit() {
    if (busy) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (mode === "login") {
        const account = await login(username, password);
        if (account) {
          onSignedIn(account);
        } else {
          setError("That username and password do not match.");
        }
      } else {
        onSignedIn(await signup({ username, password, name, cards: chosen }));
      }
    } catch (problem) {
      setError(
        problem instanceof AccountError ? problem.message : "This phone could not read or save the account. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <View style={styles.tabBar} accessibilityRole="tablist">
      <View style={styles.tabs}>
        {(
          [
            ["login", "Log in"],
            ["signup", "Sign up"],
          ] as const
        ).map(([id, label]) => {
          const on = mode === id;
          return (
          <Pressable
            key={id}
            accessibilityRole="tab"
            aria-selected={on}
            onPress={() => switchTo(id)}
            style={[styles.tab, on && styles.tabOn]}
          >
            <Text style={[styles.tabLabel, on && styles.tabLabelOn]}>{label}</Text>
          </Pressable>
          );
        })}
      </View>
      </View>
      <ScrollView style={styles.screen} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.note}>
          {mode === "login"
            ? "Accounts are kept on this phone. An account made on the desktop site will not work here."
            : "This account is kept on this phone. The comparison only uses the cards you choose here."}
        </Text>
        {mode === "signup" ? (
          <TextField label="Name" value={name} onChangeText={setName} autoComplete="name" maxLength={80} />
        ) : null}
        <TextField
          label="Username"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          maxLength={USERNAME_MAX}
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          onSubmitEditing={mode === "login" ? submit : undefined}
        />
        {mode === "signup" ? (
          <>
            <Text style={styles.caption}>At least 6 characters.</Text>
            <Text style={[styles.fieldLabel, styles.block]}>Cards you use</Text>
            <View style={styles.walletGrid}>
            {cards.map((card) => {
              const key = cardKey(card.issuer, card.card_name);
              return (
                <CardCheck
                  key={key}
                  issuer={card.issuer}
                  cardName={card.card_name}
                  on={chosen.includes(key)}
                  onPress={() => toggle(key)}
                />
              );
            })}
            </View>
          </>
        ) : null}
        <Pressable
          accessibilityRole="button"
          aria-busy={busy}
          onPress={submit}
          style={({ pressed }) => [styles.button, (pressed || busy) && styles.buttonBusy]}
        >
          <Text style={styles.buttonLabel}>{mode === "login" ? "Log in" : "Create account"}</Text>
        </Pressable>
        {error ? <Text style={styles.warning}>{error}</Text> : null}
      </ScrollView>
    </>
  );
}
