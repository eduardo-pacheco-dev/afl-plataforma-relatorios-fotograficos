import { useState } from 'react';
import {
  Button,
  Header,
  HeaderGlobalAction,
  HeaderGlobalBar,
  HeaderMenuButton,
  HeaderMenuItem,
  HeaderName,
  HeaderNavigation,
  InlineNotification,
  Loading,
  Modal,
  SideNav,
  SideNavItems,
  SideNavLink,
  SkipToContent,
  TextInput,
  Theme,
} from '@carbon/react';
import { Catalog, DataBase, History, Task, UserAvatar } from '@carbon/icons-react';
import { useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useData } from '../context/DataContext';
import { useUser } from '../context/UserContext';
import { useNotifications } from '../context/NotificationContext';

const NAV_ITEMS = [
  { path: '/', label: 'Relatórios Fotográficos', icon: Task },
  { path: '/templates', label: 'Templates', icon: Catalog },
  { path: '/historico', label: 'Histórico', icon: History },
];

function isActivePath(pathname: string, path: string): boolean {
  if (path === '/') return pathname === '/' || pathname.startsWith('/checklists');
  return pathname.startsWith(path);
}

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { actor, setActor } = useUser();
  const { demoMode, loading, error, refreshAll } = useData();
  const { notify } = useNotifications();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [actorDraft, setActorDraft] = useState(actor);
  const [demoDismissed, setDemoDismissed] = useState(false);

  const openUserModal = () => {
    setActorDraft(actor);
    setUserOpen(true);
  };

  const saveActor = () => {
    const next = actorDraft.trim();
    if (!next) return;
    setActor(next);
    setUserOpen(false);
    notify('success', 'Identificação atualizada', `As próximas ações serão registradas como ${next}.`);
  };

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="app-shell">
      <SkipToContent />
      <Theme theme="g100" as="div" className="app-nav-theme">
      <Header aria-label="AFL Relatórios Fotográficos">
        <HeaderMenuButton
          aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
          isActive={menuOpen}
          isCollapsible
          className="app-menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
        />
        <HeaderName href="#/" prefix="AFL">
          Relatórios Fotográficos
        </HeaderName>
        <HeaderNavigation aria-label="Navegação principal" className="app-desktop-nav">
          {NAV_ITEMS.map((item) => (
            <HeaderMenuItem
              key={item.path}
              href={`#${item.path}`}
              isActive={isActivePath(location.pathname, item.path)}
            >
              {item.label}
            </HeaderMenuItem>
          ))}
        </HeaderNavigation>
        <HeaderGlobalBar>
          <HeaderGlobalAction
            aria-label={`Identificação: ${actor}`}
            tooltipAlignment="end"
            onClick={openUserModal}
          >
            <UserAvatar size={20} />
          </HeaderGlobalAction>
        </HeaderGlobalBar>
      </Header>

      <SideNav
        aria-label="Navegação"
        expanded={menuOpen}
        isChildOfHeader
        isPersistent={false}
        className="app-mobile-sidenav"
        onOverlayClick={closeMenu}
        onSideNavBlur={closeMenu}
      >
        <SideNavItems>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <SideNavLink
                key={item.path}
                href={`#${item.path}`}
                isActive={isActivePath(location.pathname, item.path)}
                renderIcon={Icon}
                onClick={closeMenu}
              >
                {item.label}
              </SideNavLink>
            );
          })}
        </SideNavItems>
      </SideNav>
      </Theme>

      <main className="app-main" id="main-content">
        {demoMode && !demoDismissed && (
          <div className="demo-banner" role="note">
            <DataBase size={16} aria-hidden />
            <span>
              <strong>Modo demonstração.</strong> Os dados estão sendo salvos neste navegador. Publicado no
              Google Apps Script, o app usa a planilha automaticamente.
            </span>
            <Button kind="ghost" size="sm" onClick={() => setDemoDismissed(true)}>
              Ocultar
            </Button>
          </div>
        )}

        {loading ? (
          <div className="app-loading">
            <Loading description="Carregando dados" withOverlay={false} small />
            <p>Carregando templates e relatórios fotográficos…</p>
          </div>
        ) : (
          <>
            {error && (
              <div className="app-error">
                <InlineNotification
                  kind="error"
                  title="Não foi possível carregar os dados"
                  subtitle={error}
                  lowContrast
                  hideCloseButton
                />
                <Button kind="tertiary" size="sm" onClick={() => void refreshAll()}>
                  Tentar novamente
                </Button>
              </div>
            )}
            {children}
          </>
        )}
      </main>

      <Modal
        open={userOpen}
        modalHeading="Identificação"
        modalLabel="Registro de autoria"
        primaryButtonText="Salvar"
        secondaryButtonText="Cancelar"
        primaryButtonDisabled={!actorDraft.trim()}
        onRequestClose={() => setUserOpen(false)}
        onRequestSubmit={saveActor}
        size="sm"
      >
        <p className="modal-copy">
          O nome informado é registrado no histórico de cada ação (criação, aprovação, reprovação e
          conclusão).
        </p>
        <TextInput
          id="actor-name"
          labelText="Seu nome"
          value={actorDraft}
          maxLength={80}
          onChange={(event) => setActorDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && actorDraft.trim()) saveActor();
          }}
        />
      </Modal>
    </div>
  );
}
