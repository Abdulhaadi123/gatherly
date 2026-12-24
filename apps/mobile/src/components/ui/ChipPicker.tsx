import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { toggleChoice } from '@/lib/choice';
import { AppText } from './AppText';
import { Chip } from './Chip';
import { TextField } from './TextField';

const SHOWN_AT_FIRST = 8;

interface ChipPickerProps {
  options: { id: string; name: string }[];
  selected: string[];
  /** 1 = a tap replaces the choice. */
  max: number;
  onChange: (selected: string[]) => void;
  searchLabel: string;
  moreLabel: string;
  /** A first chip meaning "nothing", for an optional single choice. */
  noneLabel?: string;
  /** Something of the page's own between the search box and the chips. */
  above?: ReactNode;
  /** The chips step back: something else was chosen instead. */
  faded?: boolean;
  boxy?: boolean;
}

/** Choose from a long list on the page itself: a search box, a few chips, the rest on request. */
export function ChipPicker({
  options,
  selected,
  max,
  onChange,
  searchLabel,
  moreLabel,
  noneLabel,
  above,
  faded = false,
  boxy = false,
}: ChipPickerProps) {
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const needle = query.trim().toLocaleLowerCase();
  const matching = options.filter((o) => o.name.toLocaleLowerCase().includes(needle));
  const shown = all || needle ? matching : matching.slice(0, SHOWN_AT_FIRST);
  // What is chosen stays in view even when it is not among the first ones.
  const chips = [...options.filter((o) => selected.includes(o.id) && !shown.includes(o)), ...shown];

  return (
    <View style={styles.section}>
      <TextField
        label={searchLabel}
        placeholder={searchLabel}
        hideLabel
        icon="search"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
      />
      {above}
      <View style={[styles.chips, faded && styles.faded]}>
        {noneLabel ? (
          <Chip label={noneLabel} selected={selected.length === 0} onPress={() => onChange([])} />
        ) : null}
        {chips.map((o) => (
          <Chip
            key={o.id}
            boxy={boxy}
            label={o.name}
            selected={selected.includes(o.id)}
            onPress={() => onChange(toggleChoice(selected, o.id, max))}
          />
        ))}
      </View>
      {shown.length < matching.length ? (
        <Pressable accessibilityRole="button" onPress={() => setAll(true)} hitSlop={8}>
          <AppText variant="bodyStrong" color="primary">
            {moreLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  faded: { opacity: 0.45 },
});
