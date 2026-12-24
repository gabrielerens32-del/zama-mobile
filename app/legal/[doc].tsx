import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { Brand } from "../../constants/brand";
import { LEGAL_DOCS, LEGAL_REVIEW_COMPLETED, LEGAL_REVIEW_NOTICE, LegalDocId } from "../../constants/legal";

function renderBoldSegments(line: string, keyPrefix: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);

  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <Text key={`${keyPrefix}-${index}`} style={{ fontWeight: "800" }}>
          {part.slice(2, -2)}
        </Text>
      );
    }
    return <Text key={`${keyPrefix}-${index}`}>{part}</Text>;
  });
}

export default function LegalDocScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const router = useRouter();

  const docId = (doc as LegalDocId) in LEGAL_DOCS ? (doc as LegalDocId) : null;
  const legalDoc = docId ? LEGAL_DOCS[docId] : null;

  if (!legalDoc) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: Brand.color.background,
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
        }}
      >
        <Text style={{ color: Brand.color.onSurfaceVariant }}>Document not found.</Text>
      </View>
    );
  }

  const lines = legalDoc.content.split("\n");

  return (
    <View style={{ flex: 1, backgroundColor: Brand.color.background }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingTop: 55,
          paddingHorizontal: Brand.spacing.containerMargin,
          paddingBottom: 14,
          backgroundColor: Brand.color.surfaceContainerLowest,
        }}
      >
        <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12 }}>
          <Ionicons name="arrow-back" size={22} color={Brand.color.onSurface} />
        </TouchableOpacity>
        <Text
          style={{ fontSize: 17, fontWeight: "700", color: Brand.color.onSurface }}
          numberOfLines={1}
        >
          {legalDoc.title}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{
          padding: Brand.spacing.containerMargin,
          paddingBottom: 60,
        }}
      >
        {!LEGAL_REVIEW_COMPLETED && (
          <View
            style={{
              padding: 12,
              marginBottom: 12,
              borderRadius: 12,
              backgroundColor: Brand.color.surfaceContainerHigh,
              borderWidth: 1,
              borderColor: Brand.color.outline,
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: "700", color: Brand.color.onSurface }}>
              {LEGAL_REVIEW_NOTICE}
            </Text>
          </View>
        )}

        {lines.map((rawLine, index) => {
          const line = rawLine.trim();

          if (!line) {
            return <View key={index} style={{ height: 10 }} />;
          }

          if (line.startsWith("# ")) {
            return (
              <Text
                key={index}
                style={{
                  fontSize: 22,
                  fontWeight: "800",
                  color: Brand.color.onSurface,
                  marginTop: 16,
                  marginBottom: 8,
                }}
              >
                {line.replace(/^# /, "")}
              </Text>
            );
          }

          if (line.startsWith("## ")) {
            return (
              <Text
                key={index}
                style={{
                  fontSize: 17,
                  fontWeight: "700",
                  color: Brand.color.primary,
                  marginTop: 18,
                  marginBottom: 6,
                }}
              >
                {line.replace(/^## /, "")}
              </Text>
            );
          }

          if (line.startsWith("### ")) {
            return (
              <Text
                key={index}
                style={{
                  fontSize: 15,
                  fontWeight: "700",
                  color: Brand.color.onSurface,
                  marginTop: 12,
                  marginBottom: 4,
                }}
              >
                {line.replace(/^### /, "")}
              </Text>
            );
          }

          if (line.startsWith("> ")) {
            return (
              <View
                key={index}
                style={{
                  borderLeftWidth: 3,
                  borderLeftColor: Brand.color.primary,
                  paddingLeft: 12,
                  marginVertical: 8,
                }}
              >
                <Text style={{ fontStyle: "italic", color: Brand.color.onSurface, lineHeight: 21 }}>
                  {renderBoldSegments(line.replace(/^> /, ""), `q-${index}`)}
                </Text>
              </View>
            );
          }

          if (line.startsWith("* ")) {
            return (
              <View key={index} style={{ flexDirection: "row", marginBottom: 4 }}>
                <Text style={{ color: Brand.color.onSurfaceVariant, marginRight: 6 }}>•</Text>
                <Text style={{ flex: 1, color: Brand.color.onSurfaceVariant, lineHeight: 20 }}>
                  {renderBoldSegments(line.replace(/^\* /, ""), `b-${index}`)}
                </Text>
              </View>
            );
          }

          return (
            <Text
              key={index}
              style={{ color: Brand.color.onSurfaceVariant, lineHeight: 21, marginBottom: 4 }}
            >
              {renderBoldSegments(line, `p-${index}`)}
            </Text>
          );
        })}
      </ScrollView>
    </View>
  );
}
