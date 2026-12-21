// SDK 55 (@react-navigation 7) usePreventRemove callbacks carry { data: { action } } but no repeat().
// This wrapper adds repeat() so the app code written against the newer API keeps working.
import { useNavigation, usePreventRemove } from "@react-navigation/native";

type PreventRemoveEvent = Parameters<Parameters<typeof usePreventRemove>[1]>[0];

export function usePreventRemoveWithRepeat(
  prevent: boolean,
  callback: (event: PreventRemoveEvent & { repeat: () => void }) => void,
): void {
  const navigation = useNavigation();
  usePreventRemove(prevent, (event) => {
    callback({ ...event, repeat: () => navigation.dispatch(event.data.action) });
  });
}
