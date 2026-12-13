import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { AccountError, addPurchase, listPurchases, type Purchase } from "./accounts";
import { cardKey, money, purchaseWindowLeft, type CardChoice } from "./compare";
import { Dropdown } from "./Dropdown";
import { styles } from "./styles";
import { TextField } from "./TextField";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_OPTIONS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
].map((label, index) => ({ value: String(index + 1).padStart(2, "0"), label }));

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

type Props = {
  username: string;
  cards: CardChoice[];
};

function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function dateParts(iso: string): { day: string; month: string; year: string } {
  const [year, month, day] = iso.split("-");
  const name = MONTHS[Number(month) - 1];
  return name && day ? { day: String(Number(day)), month: name, year } : { day: iso, month: "", year: "" };
}

export function PurchasesScreen({ username, cards }: Props) {
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [item, setItem] = useState("");
  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [cardId, setCardId] = useState(() => (cards[0] ? cardKey(cards[0].issuer, cards[0].card_name) : ""));
  const [filter, setFilter] = useState("all");
  const [order, setOrder] = useState("newest");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    listPurchases(username)
      .then((saved) => {
        if (active) {
          setPurchases(saved);
        }
      })
      .catch(() => {
        if (active) {
          setError("This phone could not read the purchases. Try again.");
        }
      })
      .finally(() => {
        if (active) {
          setLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, [username]);

  useEffect(() => {
    const keys = cards.map((card) => cardKey(card.issuer, card.card_name));
    if (!keys.includes(cardId)) {
      setCardId(keys[0] ?? "");
    }
    if (filter !== "all" && !keys.includes(filter)) {
      setFilter("all");
    }
  }, [cards, cardId, filter]);

  const [year, month, day] = date.split("-");
  const maxDay = daysInMonth(Number(year), Number(month));
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 8 }, (_, index) => String(thisYear - index));
  if (!years.includes(year)) {
    years.unshift(year);
  }

  function setDatePart(part: "year" | "month" | "day", value: string) {
    const next = { year, month, day, [part]: value };
    const limit = daysInMonth(Number(next.year), Number(next.month));
    const safeDay = String(Math.min(Number(next.day), limit)).padStart(2, "0");
    setDate(`${next.year}-${next.month}-${safeDay}`);
  }

  async function onSave() {
    if (busy) {
      return;
    }
    const chosen = cards.find((card) => cardKey(card.issuer, card.card_name) === cardId);
    setBusy(true);
    setError("");
    try {
      await addPurchase(username, {
        item,
        merchant,
        amount,
        date,
        issuer: chosen?.issuer ?? "",
        cardName: chosen?.card_name ?? "",
      });
      setItem("");
      setMerchant("");
      setAmount("");
      setDate(today());
      setPurchases(await listPurchases(username));
      setAdding(false);
    } catch (problem) {
      setError(
        problem instanceof AccountError ? problem.message : "This phone could not save the purchase. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const shown = purchases
    .filter((purchase) => filter === "all" || cardKey(purchase.issuer, purchase.cardName) === filter)
    .slice()
    .sort((left, right) => (order === "newest" ? right.date.localeCompare(left.date) : left.date.localeCompare(right.date)));
  const count =
    filter === "all"
      ? `${shown.length} ${shown.length === 1 ? "purchase" : "purchases"}`
      : `${shown.length} of ${purchases.length} purchases`;

  return (
    <View>
      {loaded ? (
        <>
          <View style={styles.dropdownRow}>
            <Dropdown
              label="Show"
              value={filter}
              options={[
                { value: "all", label: "All cards" },
                ...cards.map((card) => ({
                  value: cardKey(card.issuer, card.card_name),
                  label: `${card.issuer} ${card.card_name}`,
                })),
              ]}
              onChange={setFilter}
            />
            <Dropdown
              label="Order"
              value={order}
              options={[
                { value: "newest", label: "Newest first" },
                { value: "oldest", label: "Oldest first" },
              ]}
              onChange={setOrder}
            />
          </View>
          <Text style={styles.count}>{count}</Text>
        </>
      ) : null}

      {adding ? (
        <View style={styles.strip}>
          <Text style={styles.group}>Add a purchase</Text>
          <TextField label="What was bought" value={item} onChangeText={setItem} placeholder="Sony TV 65 inches" maxLength={120} />
          <TextField label="Store" value={merchant} onChangeText={setMerchant} placeholder="xyz store" maxLength={120} />
          <TextField label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="200" />
          <Text style={styles.fieldLabel}>Date</Text>
          <View style={styles.dropdownRow}>
            <Dropdown
              hideLabel
              label="Month"
              value={month}
              options={MONTH_OPTIONS}
              onChange={(value) => setDatePart("month", value)}
              style={{ flex: 1.4 }}
            />
            <Dropdown
              hideLabel
              label="Day"
              value={day}
              options={Array.from({ length: maxDay }, (_, index) => {
                const number = String(index + 1).padStart(2, "0");
                return { value: number, label: String(index + 1) };
              })}
              onChange={(value) => setDatePart("day", value)}
              style={{ flex: 0.7 }}
            />
            <Dropdown
              hideLabel
              label="Year"
              value={year}
              options={years.map((value) => ({ value, label: value }))}
              onChange={(value) => setDatePart("year", value)}
              style={{ flex: 0.9 }}
            />
          </View>
          {cards.length === 0 ? (
            <Text style={styles.warning}>Choose a card on My cards before adding a purchase.</Text>
          ) : (
            <Dropdown
              label="Card"
              value={cardId}
              options={cards.map((card) => ({
                value: cardKey(card.issuer, card.card_name),
                label: `${card.issuer} ${card.card_name}`,
              }))}
              onChange={setCardId}
            />
          )}
          <Pressable
            accessibilityRole="button"
            aria-busy={busy}
            onPress={onSave}
            style={({ pressed }) => [styles.button, (pressed || busy) && styles.buttonBusy]}
          >
            <Text style={styles.buttonLabel}>Save purchase</Text>
          </Pressable>
          {purchases.length > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => setAdding(false)} style={{ marginTop: 10, alignItems: "center" }}>
              <Text style={styles.link}>Cancel</Text>
            </Pressable>
          ) : null}
          {error ? <Text style={styles.warning}>{error}</Text> : null}
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={styles.addGhost}>
          <Text style={styles.addGhostLabel}>+ Add a purchase</Text>
        </Pressable>
      )}

      {loaded ? (
        <>
          {shown.length === 0 && !adding ? (
            <Text style={styles.caption}>{purchases.length === 0 ? "Nothing recorded yet." : "Nothing on this card yet."}</Text>
          ) : null}
          {shown.map((purchase) => {
            const when = dateParts(purchase.date);
            const window = purchaseWindowLeft(purchase.issuer, purchase.cardName, purchase.date);
            return (
              <View key={purchase.id} style={styles.purchase}>
                <View style={styles.purchaseDate}>
                  <Text style={styles.purchaseDay}>{when.day}</Text>
                  <Text style={styles.purchaseMonth}>{when.month}</Text>
                  <Text style={styles.purchaseMonth}>{when.year}</Text>
                </View>
                <View style={styles.purchaseCopy}>
                  <Text style={styles.purchaseItem}>{purchase.item}</Text>
                  <Text style={styles.purchaseMeta}>
                    {purchase.issuer} {purchase.cardName}
                  </Text>
                  <Text style={styles.purchaseMeta}>
                    {purchase.merchant} · {money(purchase.amount)}
                  </Text>
                  {window ? <Text style={styles.purchaseMeta}>{window}</Text> : null}
                </View>
              </View>
            );
          })}
        </>
      ) : null}
    </View>
  );
}
