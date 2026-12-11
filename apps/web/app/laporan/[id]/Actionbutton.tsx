
"use client";

type ActionButtonProps = {
  isLost: boolean;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
};

export default function ActionButton({ isLost, onClick, disabled, loading }: ActionButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className="w-full px-6 py-3 bg-[#13527D] text-white rounded-xl font-semibold hover:bg-[#0E4164] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {loading ? "Memproses..." : isLost
        ? "Saya Menemukan Barang Ini"
        : "Saya Pemilik Barang Ini"}
    </button>
  );
}
