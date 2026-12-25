import { Link } from 'react-router-dom';

export const PyramidsBanner = () => (
  <Link to="/gradnja-piramida" className="pyramids-banner">
    <img src="/gradnja-3d/poster.jpg" alt="" loading="lazy" />
    <div className="pyramids-banner-text">
      <h2 style={{ fontSize: '1.8rem', fontWeight: '700', lineHeight: 1.2 }}>Kako bi izgledala gradnja piramida?</h2>
      <p style={{ fontSize: '1.05rem', lineHeight: 1.6, marginTop: '0.4rem', maxWidth: '56ch' }}>
        Zamišljena 3D animacija: od dolaska graditelja u dolinu do zlatnog vrha Piramide Sunca.
      </p>
      <span className="pyramids-banner-button">Pogledaj animaciju</span>
    </div>
  </Link>
);
