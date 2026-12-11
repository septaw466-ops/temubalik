import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import SearchBar from "@/components/SearchBar";
import CategoryGrid from "@/components/CategoryGrid";
import ReportList from "@/components/ReportList";
import Footer from "@/components/Footer";

export default function Home() {
  return (
    <div className="flex flex-col min-h-svh">
      <Navbar />
      <main className="flex-1">
        <Hero />
        <SearchBar />
        <CategoryGrid />
        <ReportList />
      </main>
      <Footer />
    </div>
  );
}
