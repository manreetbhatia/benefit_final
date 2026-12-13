import { Text, View } from "react-native";

import { money, PURCHASE_KINDS, type CardRow, type Comparison } from "./compare";
import { styles } from "./styles";
import { faceOf } from "./theme";

function kindLabel(value: string | null): string | null {
  if (!value) {
    return null;
  }
  return PURCHASE_KINDS.find((option) => option.value === value)?.label ?? value.replaceAll("_", " ");
}

function chipsOf(lines: string[]): string[] {
  const chips: string[] = [];
  for (const line of lines) {
    const days = line.match(/(\d+)\s+days/);
    const hours = line.match(/(\d+)\s+hours/);
    const cap = line.match(/up to (\$[\d,]+)/);
    if (days) {
      chips.push(`${days[1]} days`);
    }
    if (hours) {
      chips.push(`${hours[1]} hours`);
    }
    if (cap) {
      chips.push(`${cap[1]} cap`);
    }
    if (/this card does not offer return/i.test(line) || /return protection: this card does not/i.test(line)) {
      chips.push("no return");
    } else if (/return protection: this category is not covered/i.test(line) || /return protection: .*not offered/i.test(line)) {
      chips.push("no return");
    } else if (/status.: .not_offered|does not offer/i.test(line) && /return/i.test(line)) {
      chips.push("no return");
    }
  }
  return chips.filter((chip, index) => chips.indexOf(chip) === index).slice(0, 3);
}

export function ResultView({ result }: { result: Comparison }) {
  const bits = [result.item || "that purchase"];
  if (result.size && !bits[0].includes(result.size)) {
    bits.push(result.size);
  }
  if (result.merchant) {
    bits.push(`from ${result.merchant}`);
  }
  const winnerLabels = new Set(result.winners.map((row) => row.label));
  const rest = result.cards.filter((row) => !winnerLabels.has(row.label));
  const calm = result.winners.length === 0;
  const kind = kindLabel(result.category);
  const meta = [kind, result.amount ? money(result.amount) : null].filter(Boolean).join(" · ");

  return (
    <View style={styles.result}>
      <View style={styles.resultSummary}>
        <Text style={styles.eyebrow}>This purchase</Text>
        <Text style={styles.resultItem}>{bits.join(" ")}</Text>
        {meta ? <Text style={styles.resultMeta}>{meta}</Text> : null}
      </View>

      {result.notes.map((note) => (
        <Text key={note} style={styles.warning}>
          {note}
        </Text>
      ))}

      <Text style={styles.useThis}>{result.headline}</Text>
      {result.detail ? <Text style={styles.resultLead}>{result.detail}</Text> : null}

      {calm ? null : (
        <View style={result.winners.length > 1 ? styles.walletGrid : undefined}>
          {result.winners.map((row) => (
            <WinnerCard key={row.label} row={row} share={result.winners.length > 1} />
          ))}
        </View>
      )}

      {result.because.length ? (
        <View style={styles.whyPanel}>
          <Text style={styles.eyebrow}>{calm ? "What we need" : "Why this card"}</Text>
          {result.because.map((line, index) => (
            <View key={line} style={[styles.whyRow, index === 0 && styles.whyRowFirst]}>
              <View style={styles.whyMark} />
              <Text style={styles.whyText}>{line}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {rest.length ? (
        <View style={styles.compareBlock}>
          <Text style={styles.eyebrow}>Also compared</Text>
          {rest.map((row, index) => (
            <View key={row.label} style={styles.compareCard}>
              <View style={[styles.compareStripe, { backgroundColor: faceOf(row.issuer) }]} />
              <View style={styles.compareCopy}>
                <View style={styles.compareHead}>
                  <Text style={styles.compareIndex}>{index + 1 + result.winners.length}</Text>
                  <View style={styles.compareNames}>
                    <Text style={styles.compareIssuer}>{row.issuer}</Text>
                    <Text style={styles.compareName}>{row.card_name}</Text>
                  </View>
                </View>
                {chipsOf(row.lines).length ? (
                  <View style={styles.chips}>
                    {chipsOf(row.lines).map((chip) => (
                      <View key={chip} style={styles.compareChip}>
                        <Text style={styles.compareChipText}>{chip}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {row.lines.slice(0, 2).map((line) => (
                  <Text key={line} style={styles.compareFact}>
                    {line}
                  </Text>
                ))}
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function WinnerCard({ row, share }: { row: CardRow; share: boolean }) {
  return (
    <View
      style={[
        styles.plastic,
        styles.plasticWin,
        styles.resultWinner,
        share ? styles.walletCard : null,
        { backgroundColor: faceOf(row.issuer) },
      ]}
    >
      <View>
        <Text style={styles.plasticIssuer}>{row.issuer}</Text>
        <Text style={styles.plasticName}>{row.card_name}</Text>
      </View>
      <View style={styles.chips}>
        {chipsOf(row.lines).map((chip) => (
          <View key={chip} style={styles.chip}>
            <Text style={styles.chipText}>{chip}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
