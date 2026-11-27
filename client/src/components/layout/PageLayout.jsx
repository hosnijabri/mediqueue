// PageLayout wraps every patient-facing page.
// It adds the Navbar at the top, Footer at the bottom,
// and the correct padding so content doesn't hide under the fixed Navbar.
import Navbar from './Navbar';
import Footer from './Footer';

export default function PageLayout({ children, noFooter = false }) {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      {/* pt-16 = 64px = exact height of the Navbar (h-16) */}
      <main className="flex-1 pt-16">
        {children}
      </main>
      {!noFooter && <Footer />}
    </div>
  );
}
