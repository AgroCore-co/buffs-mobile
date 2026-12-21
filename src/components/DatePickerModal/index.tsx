import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import DateTimePicker, { DateType, useDefaultStyles} from "react-native-ui-datepicker";
import dayjs from "dayjs";
import { Modal } from "../Modal";
import { colors } from "../../styles/colors";
import { useTranslation } from "react-i18next";

interface DatePickerModalProps {
  visible: boolean;
  date?: string; // data inicial no formato ISO ou "YYYY-MM-DD"
  onClose: () => void;
  onSelectDate: (date: string) => void; // Retorna a data selecionada em ISO
  maxDate?: Date; // última data escolhível (ex.: hoje)
  minDate?: Date; // primeira data escolhível (ex.: amanhã)
}

export function DatePickerModal({ visible, date, onClose, onSelectDate, maxDate, minDate }: DatePickerModalProps) {
    let today = new Date();
    const defaultStyles = useDefaultStyles();
    const [selectedDate, setSelectedDate] = useState<DateType>();
    const { t } = useTranslation("common");
    
  return (
    <Modal visible={visible} onClose={onClose}>
      <View style={styles.container}>
        <Text style={styles.title}>{t("selectDate")}</Text>

        <DateTimePicker
          mode="single"
          date={selectedDate}
          onChange={({ date }) =>  setSelectedDate(date)}
          locale="pt-br"
          maxDate={maxDate}
          minDate={minDate}
          monthCaptionFormat="full"
          styles={{
            ...defaultStyles,
            today: { borderColor: colors.brand.dark, borderWidth: 2 }, // Add a border to today's date
            selected: { backgroundColor: colors.brand.dark }, // Highlight the selected day
            selected_label: { color: colors.text.accent }, // Highlight the selected day label
         }}
        />

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.button, styles.cancelButton]}
            onPress={onClose}
          >
            <Text style={styles.cancelText}>{t("actions.cancel")}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, styles.confirmButton]}
            onPress={() => {
              onSelectDate(dayjs(selectedDate).toISOString());
              onClose();
            }}
          >
            <Text style={styles.confirmText}>{t("actions.confirm")}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    alignItems: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.text.heading,
    marginBottom: 16,
  },
  footer: {
    flexDirection: "row",
    marginTop: 16,
    justifyContent: "space-between",
    width: "100%",
  },
  button: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  cancelButton: {
    backgroundColor: colors.bg.input,
    marginRight: 8,
  },
  confirmButton: {
    backgroundColor: colors.brand.primary,
    marginLeft: 8,
  },
  cancelText: {
    color: colors.text.muted,
    fontWeight: "700",
  },
  confirmText: {
    color: colors.text.heading,
    fontWeight: "700",
  },
});
