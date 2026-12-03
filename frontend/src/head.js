(function() {
      const STORAGE_KEY = 'lia-theme';
      const stored = localStorage.getItem(STORAGE_KEY);
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const osTheme = prefersDark ? 'dark' : 'light';
      const theme = stored === 'auto' ? 'auto' : (stored || osTheme);
      const effectiveTheme = theme === 'auto' ? osTheme : theme;
      document.documentElement.setAttribute('data-theme', theme);
      document.documentElement.style.colorScheme = effectiveTheme;
      const meta = document.getElementById('colorSchemeMeta');
      if (meta) meta.content = effectiveTheme;
      let sidebarCollapsed = false;
      try { sidebarCollapsed = localStorage.getItem('lia-sidebar-collapsed') === '1'; } catch {}
      document.documentElement.setAttribute('data-sidebar', sidebarCollapsed ? 'collapsed' : 'expanded');
      let pipelineCollapsed = false;
      try { pipelineCollapsed = localStorage.getItem('lia-pipeline-collapsed') === '1'; } catch {}
      document.documentElement.setAttribute('data-pipeline', pipelineCollapsed ? 'collapsed' : 'expanded');
    })();
