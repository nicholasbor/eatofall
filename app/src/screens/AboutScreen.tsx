// About and data sources. The FSANZ licence requires this screen: credit, a
// link to the database, the licence and the Limitation of Data statement, and
// a note that the data is Australian (docs/recipe-generation.md, "Licences").

import { Linking, StyleSheet, Text } from 'react-native';

import { Card } from '../components/Card';
import { LinkRow } from '../components/LinkRow';
import { Screen } from '../components/Screen';
import { useTheme, type Theme } from '../theme';

const FSANZ = 'https://www.foodstandards.gov.au/science-data/monitoringnutrients/afcd';

export function AboutScreen() {
  const styles = makeStyles(useTheme());
  const open = (url: string) => () => void Linking.openURL(url).catch(() => undefined);
  return (
    <Screen title="About" back>
      <Card title="How it works">
        <Text style={styles.body}>
          An AI writes the recipes from the food in your pantry. The calories and macros never come from the AI: they
          are calculated from the nutrition data below, using the raw weight of each ingredient.
        </Text>
        <Text style={styles.body}>
          General guidance only, not medical advice. See a doctor if you’re pregnant, breastfeeding or managing a
          medical condition.
        </Text>
      </Card>
      <Card title="Data sources">
        <Text style={styles.body}>
          Nutrition data is from the Australian Food Composition Database, Release 3, by Food Standards Australia New
          Zealand (FSANZ). The data is Australian, and has been adapted for this app. FSANZ does not endorse EATOFALL.
        </Text>
        <LinkRow label="Australian Food Composition Database" onPress={open(FSANZ)} />
        <LinkRow label="Licence and limitation of data" onPress={open(`${FSANZ}/datauserlicenceagreement`)} />
        <Text style={styles.body}>
          A few foods FSANZ doesn’t list, such as dragon fruit, use values from USDA FoodData Central.
        </Text>
        <LinkRow label="USDA FoodData Central" onPress={open('https://fdc.nal.usda.gov')} />
        <Text style={styles.body}>
          Packaged products are from Open Food Facts, a database anyone can edit, made available under the Open
          Database License. Check the packet: labels change, and entries can be wrong or incomplete.
        </Text>
        <LinkRow label="Open Food Facts" onPress={open('https://world.openfoodfacts.org')} />
        <LinkRow label="Open Database License" onPress={open('https://opendatacommons.org/licenses/odbl/1-0/')} />
      </Card>
    </Screen>
  );
}

function makeStyles({ colors, typography }: Theme) {
  return StyleSheet.create({
    body: { ...typography.body, color: colors.onBackground },
  });
}
