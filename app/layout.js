import './styles.css';

export const metadata = {
  title: 'Nourish — Your food journal',
  description: 'A personal food, movement, and weight journal.',
};

export default function Layout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
