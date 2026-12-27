import { ClipboardPaste, Copy, Scissors, Type } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { copyToClipboard, readClipboardText } from "../lib/clipboard";
import { useI18n } from "../lib/i18n";
import type { Notify } from "../types";

export type ContextMenuItem =
  | { type: "separator" }
  | {
      type?: "item";
      id?: string;
      label: string;
      icon?: ReactNode;
      onSelect: () => void | Promise<void>;
      danger?: boolean;
      disabled?: boolean;
      shortcut?: string;
    };

type MenuEventLike = {
  clientX: number;
  clientY: number;
  preventDefault?: () => void;
  stopPropagation?: () => void;
};

interface ContextMenuContextValue {
  openMenu: (event: MenuEventLike, items: ContextMenuItem[]) => void;
  closeMenu: () => void;
}

const ContextMenuContext = createContext<ContextMenuContextValue>({
  openMenu: () => undefined,
  closeMenu: () => undefined,
});

export function useContextMenu(): ContextMenuContextValue {
  return useContext(ContextMenuContext);
}

type EditableElement = HTMLInputElement | HTMLTextAreaElement;

const TEXT_INPUT_TYPES = new Set([
  "text",
  "search",
  "email",
  "password",
  "url",
  "tel",
  "number",
]);

function isEditableTarget(target: EventTarget | null): target is EditableElement {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) {
    return TEXT_INPUT_TYPES.has((target.type || "text").toLowerCase());
  }
  return false;
}

function insertIntoField(field: EditableElement, text: string): void {
  const start = field.selectionStart ?? field.value.length;
  const end = field.selectionEnd ?? field.value.length;
  const next = `${field.value.slice(0, start)}${text}${field.value.slice(end)}`;
  const proto =
    field instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  field.focus();
  if (setter) setter.call(field, next);
  else field.value = next;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  const caret = start + text.length;
  try {
    field.setSelectionRange(caret, caret);
  } catch {
    // Поле может не поддерживать выделение (например, number).
  }
}

interface MenuState {
  x: number;
  y: number;
  items: ContextMenuItem[];
  activeIndex: number;
}

export function ContextMenuProvider({
  children,
  notify,
}: {
  children: ReactNode;
  notify?: Notify;
}) {
  const { t } = useI18n();
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => {
    setMenu(null);
    setPosition(null);
  }, []);

  const openMenu = useCallback<ContextMenuContextValue["openMenu"]>((event, items) => {
    event.preventDefault?.();
    event.stopPropagation?.();
    const visible = items.length > 0 ? items : [];
    const firstEnabled = visible.findIndex(
      (item) => item.type !== "separator" && !item.disabled,
    );
    setPosition(null);
    setMenu({
      x: event.clientX,
      y: event.clientY,
      items: visible,
      activeIndex: firstEnabled,
    });
  }, []);

  // Нативное контекстное меню для полей ввода заменяется кастомным.
  useEffect(() => {
    const handleNative = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target;
      if (!isEditableTarget(target)) {
        // Собственные контекстные меню открываются обработчиками компонентов
        // и уже вызывают preventDefault; для остальных областей нативное меню скрываем.
        event.preventDefault();
        return;
      }
      const field = target;
      const readOnly = field.readOnly || field.disabled;
      const hasSelection = (field.selectionEnd ?? 0) > (field.selectionStart ?? 0);
      const isPassword = field instanceof HTMLInputElement && field.type === "password";

      const start = field.selectionStart ?? field.value.length;
      const end = field.selectionEnd ?? field.value.length;

      const selectRange = () => {
        field.focus();
        try {
          field.setSelectionRange(start, end);
        } catch {
          // Поле может не поддерживать выделение (например, number).
        }
      };

      const doCopy = async (cut: boolean) => {
        const selected = field.value.slice(start, end);
        closeMenu();
        const ok = await copyToClipboard(selected);
        if (!ok) {
          notify?.(t("chat.copyFailed"), "error");
          return;
        }
        if (cut) {
          selectRange();
          insertIntoField(field, "");
        }
      };

      const doPaste = async () => {
        const text = await readClipboardText();
        if (text !== null) {
          if (text) {
            selectRange();
            insertIntoField(field, text);
          } else {
            field.focus();
          }
          closeMenu();
          return;
        }
        field.focus();
        let ok = false;
        try {
          ok = document.execCommand("paste");
        } catch {
          ok = false;
        }
        if (!ok) notify?.(t("menu.pasteFailed"), "error");
        closeMenu();
      };

      const doSelectAll = () => {
        field.focus();
        field.select();
        closeMenu();
      };

      openMenu(event, [
        {
          label: t("menu.cut"),
          icon: <Scissors size={15} />,
          shortcut: "Ctrl+X",
          disabled: readOnly || isPassword || !hasSelection,
          onSelect: () => void doCopy(true),
        },
        {
          label: t("menu.copy"),
          icon: <Copy size={15} />,
          shortcut: "Ctrl+C",
          disabled: isPassword || !hasSelection,
          onSelect: () => void doCopy(false),
        },
        {
          label: t("menu.paste"),
          icon: <ClipboardPaste size={15} />,
          shortcut: "Ctrl+V",
          disabled: readOnly,
          onSelect: () => void doPaste(),
        },
        { type: "separator" },
        {
          label: t("menu.selectAll"),
          icon: <Type size={15} />,
          shortcut: "Ctrl+A",
          onSelect: doSelectAll,
        },
      ]);
    };
    document.addEventListener("contextmenu", handleNative);
    return () => document.removeEventListener("contextmenu", handleNative);
  }, [closeMenu, notify, openMenu, t]);

  // Закрытие по клику вне меню, прокрутке и потере фокуса.
  useEffect(() => {
    if (!menu) return;
    const handlePointer = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        closeMenu();
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeMenu();
      }
    };
    const handleDismiss = () => closeMenu();
    document.addEventListener("mousedown", handlePointer, true);
    window.addEventListener("scroll", handleDismiss, true);
    window.addEventListener("resize", handleDismiss);
    window.addEventListener("blur", handleDismiss);
    window.addEventListener("keydown", handleKey, true);
    return () => {
      document.removeEventListener("mousedown", handlePointer, true);
      window.removeEventListener("scroll", handleDismiss, true);
      window.removeEventListener("resize", handleDismiss);
      window.removeEventListener("blur", handleDismiss);
      window.removeEventListener("keydown", handleKey, true);
    };
  }, [menu, closeMenu]);

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const margin = 8;
    const left = Math.max(
      margin,
      Math.min(menu.x, window.innerWidth - rect.width - margin),
    );
    const top = Math.max(
      margin,
      Math.min(menu.y, window.innerHeight - rect.height - margin),
    );
    setPosition({ left, top });
  }, [menu]);

  // Фокус переносим после того, как меню стало видимым и получило координаты.
  useLayoutEffect(() => {
    if (menu && position) {
      menuRef.current?.focus({ preventScroll: true });
    }
  }, [menu, position]);

  const enabledIndexes = useMemo(() => {
    if (!menu) return [];
    const result: number[] = [];
    menu.items.forEach((item, index) => {
      if (item.type !== "separator" && !item.disabled) result.push(index);
    });
    return result;
  }, [menu]);

  const moveActive = useCallback(
    (direction: 1 | -1) => {
      if (!menu || enabledIndexes.length === 0) return;
      const current = enabledIndexes.indexOf(menu.activeIndex);
      const next =
        current < 0
          ? direction > 0
            ? 0
            : enabledIndexes.length - 1
          : (current + direction + enabledIndexes.length) % enabledIndexes.length;
      setMenu({ ...menu, activeIndex: enabledIndexes[next] });
    },
    [menu, enabledIndexes],
  );

  const activate = useCallback(
    (index: number) => {
      if (!menu) return;
      const item = menu.items[index];
      if (!item || item.type === "separator" || item.disabled) return;
      closeMenu();
      void item.onSelect();
    },
    [menu, closeMenu],
  );

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!menu) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      if (enabledIndexes.length > 0) {
        setMenu({ ...menu, activeIndex: enabledIndexes[0] });
      }
    } else if (event.key === "End") {
      event.preventDefault();
      if (enabledIndexes.length > 0) {
        setMenu({ ...menu, activeIndex: enabledIndexes[enabledIndexes.length - 1] });
      }
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate(menu.activeIndex);
    } else if (event.key === "Tab") {
      event.preventDefault();
      closeMenu();
    }
  };

  const value = useMemo(() => ({ openMenu, closeMenu }), [openMenu, closeMenu]);

  return (
    <ContextMenuContext.Provider value={value}>
      {children}
      {menu &&
        createPortal(
          <div
            ref={menuRef}
            className="context-menu"
            role="menu"
            aria-label={t("menu.aria")}
            tabIndex={-1}
            style={{
              left: position?.left ?? menu.x,
              top: position?.top ?? menu.y,
              visibility: position ? "visible" : "hidden",
            }}
            onKeyDown={handleMenuKeyDown}
          >
            {menu.items.length === 0 ? (
              <div className="context-menu-empty">{t("menu.noActions")}</div>
            ) : (
              menu.items.map((item, index) =>
                item.type === "separator" ? (
                  <div className="context-menu-sep" role="separator" key={`sep-${index}`} />
                ) : (
                  <button
                    key={item.id ?? `${item.label}-${index}`}
                    type="button"
                    role="menuitem"
                    className={`context-menu-item ${item.danger ? "is-danger" : ""} ${
                      index === menu.activeIndex ? "is-active" : ""
                    }`}
                    disabled={item.disabled}
                    onMouseEnter={() =>
                      !item.disabled && setMenu({ ...menu, activeIndex: index })
                    }
                    onClick={() => activate(index)}
                  >
                    {item.icon && <span className="context-menu-icon">{item.icon}</span>}
                    <span className="context-menu-label">{item.label}</span>
                    {item.shortcut && (
                      <span className="context-menu-shortcut">{item.shortcut}</span>
                    )}
                  </button>
                ),
              )
            )}
          </div>,
          document.body,
        )}
    </ContextMenuContext.Provider>
  );
}

