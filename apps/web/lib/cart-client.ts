"use client";
import { useEffect, useState } from "react";

export interface CartItem { variantId: string; qty: number; phoneModelId?: number; lookbookId?: string }
const KEY = "cart";
const EVT = "cart-change";

export function readCart(): CartItem[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function writeCart(items: CartItem[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(EVT));
}
export function addToCart(item: CartItem) {
  const cart = readCart();
  const hit = cart.find((c) => c.variantId === item.variantId && c.phoneModelId === item.phoneModelId && c.lookbookId === item.lookbookId);
  if (hit) hit.qty = Math.min(20, hit.qty + item.qty); else cart.push(item);
  writeCart(cart);
}
/** The cart holds only ids and quantities. Prices always come from the server (/api/v1/cart/price). */
export function useCart() {
  const [items, setItems] = useState<CartItem[]>([]);
  useEffect(() => {
    const sync = () => setItems(readCart());
    sync();
    window.addEventListener(EVT, sync); window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVT, sync); window.removeEventListener("storage", sync); };
  }, []);
  return items;
}
