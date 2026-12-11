"use client";

export default function Footer() {
  const handlePlaceholderClick = (e: React.MouseEvent) => {
    e.preventDefault();
    alert("Halaman ini segera hadir.");
  };

  return (
    <footer className="bg-[#13527D] text-white pt-16 pb-8 border-t border-[#1E5E8A]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
          <div className="col-span-1 md:col-span-1">
            <div className="flex items-center gap-2 mb-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2879A7] text-white font-bold text-lg">
                T
              </div>
              <span className="text-xl font-extrabold tracking-tight">TEMUBALIK</span>
            </div>
            <p className="text-[#CBD5E1] text-sm leading-relaxed max-w-xs">
              Platform komunitas untuk melaporkan dan menemukan barang hilang
              atau ditemukan. Kembalikan barang Anda bersama TEMUBALIK.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-6">
              Produk
            </h3>
            <ul className="space-y-3 text-[#CBD5E1] text-sm">
              <li>
                <a
                  href="#"
                  onClick={handlePlaceholderClick}
                  className="hover:text-[#93C5FD] transition-colors"
                >
                  Lapor Barang Hilang
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={handlePlaceholderClick}
                  className="hover:text-[#93C5FD] transition-colors"
                >
                  Lapor Barang Ditemukan
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={handlePlaceholderClick}
                  className="hover:text-[#93C5FD] transition-colors"
                >
                  Cari Laporan
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={handlePlaceholderClick}
                  className="hover:text-[#93C5FD] transition-colors"
                >
                  Kategori Barang
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-6">
              Perusahaan
            </h3>
            <ul className="space-y-3 text-[#CBD5E1] text-sm">
              <li>
                <a
                  href="#"
                  onClick={handlePlaceholderClick}
                  className="hover:text-[#93C5FD] transition-colors"
                >
                  Tentang Kami
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={handlePlaceholderClick}
                  className="hover:text-[#93C5FD] transition-colors"
                >
                  Karir
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={handlePlaceholderClick}
                  className="hover:text-[#93C5FD] transition-colors"
                >
                  Blog
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={handlePlaceholderClick}
                  className="hover:text-[#93C5FD] transition-colors"
                >
                  Pusat Bantuan
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white uppercase tracking-wider mb-6">
              Kontak
            </h3>
            <ul className="space-y-3 text-[#CBD5E1] text-sm">
              <li className="flex items-start gap-3">
                <svg className="w-4 h-4 flex-shrink-0 text-[#2879A7]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                <p className="text-sm">support@temubalik.id <span className="text-xs text-[#93C5FD] ml-1">(contoh)</span></p>
              </li>
              <li className="flex items-start gap-3">
                <svg className="w-4 h-4 flex-shrink-0 text-[#2879A7]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <p className="text-sm">+62 812-3456-7890 <span className="text-xs text-[#93C5FD] ml-1">(contoh)</span></p>
              </li>
              <li className="flex items-start gap-3">
                <svg className="w-4 h-4 flex-shrink-0 text-[#2879A7]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                <p className="text-sm">Jl. Raya Kampus No. 123, Kota <span className="text-xs text-[#93C5FD] ml-1">(contoh)</span></p>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-[#1E5E8A] pt-8 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-[#94A3B8] text-sm">
            &copy; 2026 TEMUBALIK. All rights reserved.
          </p>
          <div className="flex gap-4">
            <a
              href="#"
              onClick={handlePlaceholderClick}
              className="w-8 h-8 rounded-full bg-[#2879A7] flex items-center justify-center hover:bg-[#1E6E96] transition-colors"
              aria-label="Instagram"
            >
              <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2.163C3.275 2.163 2.163 3.275 2.163 12c0 8.727 1.112 9.837 9.837 9.837.55 0 1.01-.45 1.01-1V16.65c-.55-.01-1-.46-1-1s.45-1 1-1v-1.92c0-.55.45-1 1-1s1 .45 1 1v1.92c0 .55.45 1 1 1s1-.46 1-1V12c0-.55 0-9.837-9.837-9.837zM12 10.162c-1.055 0-1.915.84-1.915 1.875s.86 1.875 1.915 1.875 1.915-.84 1.915-1.875-.86-1.875-1.915-1.875zm7.06 4.5c0 .82-.66 1.485-1.485 1.485-.82 0-1.485-.66-1.485-1.485 0-.825.665-1.485 1.485-1.485.825 0 1.485.66 1.485 1.485z" />
              </svg>
            </a>
            <a
              href="#"
              onClick={handlePlaceholderClick}
              className="w-8 h-8 rounded-full bg-[#2879A7] flex items-center justify-center hover:bg-[#1E6E96] transition-colors"
              aria-label="Twitter"
            >
              <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8.29 20.251c7.547 0 11.675-6.253 11.675-11.675 0-.178 0-.355-.012-.53A8.348 8.348 0 0022 5.92a8.19 8.19 0 00-2.357.646 4.118 4.118 0 011.804-2.27 8.224 8.224 0 00-2.605.996 4.107 4.107 0 01-1.853.793 4.1 4.1 0 01-1.541-.497 4.127 4.127 0 01-3.862 1.615 8.23 8.23 0 00-4.907 2.17c-.34.09-.68.14-1.02.14a5.56 5.56 0 01-3.925-1.55c-.465-.73-.5-1.673-.165-2.57.34-.91 1.08-1.553 1.947-1.852-.11-.535-.26-1.05-.26-1.63 0-.355.075-.696.18-1.035 0-.045 0-.09.006-.135a3 3 0 01.244-.836c-.026-.007-.05-.017-.076-.023A8.238 8.238 0 004.987 17c2.39 3.56 6.545 6.23 11.305 6.23a11.636 11.636 0 005.672-1.455 4.176 4.176 0 01-1.893-.508A4.135 4.135 0 0015.386 17c-.213-.05-.427-.11-.635-.176.582-.736.9-1.6.9-2.535 0-1.41-.61-2.73-1.63-3.655 1.29.33 2.72.507 4.24.507q.21 0 .42-.007A4.132 4.132 0 0022 11.05c0-1.292-.23-2.552-.67-3.736.278.47.62.926 1.02 1.424a8.195 8.195 0 01-3.63-2.2c-.78-1.28-1.84-2.382-3.076-3.282a8.23 8.23 0 00-5.062-1.69c-2.696 0-5.205 1.275-6.934 3.267a8.23 8.23 0 00-1.13-4.028c0-.882.23-1.733.648-2.525A4.14 4.14 0 014.987 2.27a8.236 8.236 0 00-2.288 1.485A8.2 8.2 0 002 5.92a8.19 8.19 0 001.485 4.424c0 .558.064 1.106.18 1.63 1.43 1.406 3.37 2.332 5.535 2.435-.557.23-1.14.376-1.726.404-.58.13-1.165.21-1.754.21-.285 0-.57-.03-.85-.076A8.123 8.123 0 015 17.05a8.123 8.123 0 011.806-4.124c0-.888.24-1.747.65-2.535-.13-.01-.255-.027-.385-.04a4.12 4.12 0 011.554-3.655c0-.356.025-.703.076-1.045 0-.023.01-.045.012-.07A8.135 8.135 0 007.063 20.25h.228z" />
              </svg>
            </a>
            <a
              href="#"
              onClick={handlePlaceholderClick}
              className="w-8 h-8 rounded-full bg-[#2879A7] flex items-center justify-center hover:bg-[#1E6E96] transition-colors"
              aria-label="TikTok"
            >
              <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20.083 1.5C17.239.38 13.527 0 12 0c-2.719 0-6.309.22-9.743 2.233C.771 3.527 0 6.739 0 9.5c0 2.767.771 5.977 2.257 8.257 3.434 2.012 7.024 2.233 9.743 2.233 1.527 0 5.239-.38 8.083-1.5V1.5zm-3.414 20.697c-.465-.26-1.01-.645-1.545-1.137a29.8 29.8 0 01-4.902-3.968 30.3 30.3 0 01-3.977-4.92c-.492-.535-.877-1.08-1.137-1.545-.61-1.055-.956-2.167-.956-3.187 0-1.021.346-2.134.957-3.19.26-.464.645-1.01 1.137-1.545a30.3 30.3 0 014.92-3.977c1.33-.993 2.83-1.836 4.52-2.373a12 12 0 012.19-.368c.935-.08 1.873-.08 2.807 0 .735.12 1.457.372 2.154.372 1.05 0 2.163-.346 3.187-.956 1.02-.607 1.565-1.152 1.825-1.617.535-.965.83-2.01.83-3.03 0-1.02-.295-2.064-.83-3.03-.26-.465-.805-1.01-1.825-1.617-1.024-.61-2.137-.956-3.187-.956-1.293 0-2.232.064-2.805.12-.637.064-1.253.21-1.858.372-1.69.537-3.19 1.38-4.52 2.373a30.3 30.3 0 01-4.92 3.977c-.492.535-.877 1.08-1.137 1.545-.61 1.056-.956 2.169-.956 3.19 0 1.02.346 2.132.956 3.187.26.465.645 1.01 1.137 1.545a30.3 30.3 0 013.977 4.92c.993 1.33 1.836 2.83 2.373 4.52.124.734.374 1.456.374 2.19 0 .734-.25 1.456-.374 2.19-.537 1.69-1.38 3.19-2.373 4.52a29.8 29.8 0 01-3.92 3.968 30 30 0 01-1.545 1.137c-1.055.61-2.167.956-3.187.956-1.02 0-2.133-.346-3.187-.956-1.02-.607-1.565-1.152-1.825-1.617-.535-.965-.83-2.01-.83-3.03s.295-2.065.83-3.03c.26-.464.805-1.01 1.825-1.617 1.054-.61 2.167-.956 3.187-.956 1.021 0 2.133.346 3.187.956.465.26 1.01.645 1.545 1.137a29.8 29.8 0 014.902 3.968c1.33.993 2.83 1.836 4.52 2.373.125.735.374 1.457.374 2.19s-.249 1.455-.374 2.19c-.543 1.688-1.386 3.187-2.38 4.52a30.3 30.3 0 01-3.92 3.968c-.535.492-1.08.877-1.545 1.137-1.054.61-2.167.956-3.187.956s-2.132-.346-3.187-.956c-1.02-.607-1.565-1.152-1.825-1.617-.535-.965-.83-2.01-.83-3.03s.295-2.064.83-3.03c.26-.464.805-1.01 1.825-1.617 1.054-.61 2.167-.956 3.187-.956 1.021 0 2.133.346 3.187.956.465.26 1.01.645 1.545 1.137a30.3 30.3 0 013.92 3.977c1.69.537 3.19 1.38 4.52 2.373.125.734.374 1.456.374 2.19 0 .735-.249 1.456-.374 2.19-.537 1.69-1.38 3.19-2.373 4.52a29.8 29.8 0 01-3.92 3.968c-.535.492-1.08.877-1.545 1.137-1.055.61-2.167.956-3.187.956-1.02 0-2.133-.346-3.187-.956-1.02-.607-1.565-1.152-1.825-1.617-.535-.965-.83-2.01-.83-3.03s.295-2.064.83-3.03c.26-.464.805-1.01 1.825-1.617 1.054-.61 2.167-.956 3.187-.956 1.02 0 2.133.346 3.187.956.465.26 1.01.645 1.545 1.137a29.8 29.8 0 014.902 3.968c1.33.993 2.83 1.836 4.52 2.373.125.735.374 1.457.374 2.19 0 .734-.249 1.456-.374 2.19-.537 1.69-1.38 3.19-2.373 4.52a30.3 30.3 0 01-3.92 3.968c-.535.492-1.08.877-1.545 1.137-1.054.61-2.167.956-3.187.956-1.02 0-2.133-.346-3.187-.956-1.02-.607-1.565-1.152-1.825-1.617-.535-.965-.83-2.01-.83-3.03s.295-2.064.83-3.03c.26-.464.805-1.01 1.825-1.617 1.054-.61 2.167-.956 3.187-.956 1.021 0 2.134.346 3.188.957z" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
