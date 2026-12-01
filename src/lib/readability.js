(function() {
  'use strict';

  function Readability(uri, options) {
    this.uri = uri;
    this._options = options || {};
    this._parsed = false;
    this._doc = null;
    this._articleTitle = null;
    this._articleByline = null;
    this._articleDir = null;
    this._articleSiteName = null;
    this._attempts = [];
  }

  Readability.prototype = {
    parse: function(doc) {
      this._doc = doc;
      this._parsed = true;
      
      this._grabArticle();
      this._postProcessContent();
      
      return this._articleData();
    },

    _grabArticle: function() {
      const doc = this._doc;
      const body = doc.body;
      
      if (!body) return;

      const candidates = this._getCandidates();
      const topCandidate = this._getTopCandidate(candidates);
      
      if (topCandidate) {
        this._article = topCandidate;
        this._cleanArticle();
      } else {
        this._article = body.cloneNode(true);
      }
    },

    _getCandidates: function() {
      const candidates = [];
      const elements = this._doc.querySelectorAll('p, pre, td, div, article, section');
      
      for (let i = 0; i < elements.length; i++) {
        const element = elements[i];
        const score = this._getCandidateScore(element);
        if (score > 0) {
          candidates.push({ element, score });
        }
      }
      
      return candidates;
    },

    _getCandidateScore: function(element) {
      let score = 0;
      const className = element.className || '';
      const id = element.id || '';
      
      if (/(comment|meta|footer|header|nav|sidebar|advertisement|ad|social|share)/i.test(className + id)) {
        return 0;
      }
      
      const textContent = element.textContent || '';
      const textLength = textContent.trim().length;
      
      if (textLength < 100) return 0;
      
      score += Math.min(textLength / 100, 50);
      
      const linkDensity = this._getLinkDensity(element);
      score *= (1 - linkDensity);
      
      if (/article|content|main|post|entry/i.test(className + id)) {
        score *= 1.5;
      }
      
      return score;
    },

    _getLinkDensity: function(element) {
      const links = element.getElementsByTagName('a');
      let linkLength = 0;
      for (let i = 0; i < links.length; i++) {
        linkLength += links[i].textContent.length;
      }
      const textLength = element.textContent.length;
      return textLength > 0 ? linkLength / textLength : 0;
    },

    _getTopCandidate: function(candidates) {
      candidates.sort((a, b) => b.score - a.score);
      return candidates[0]?.element || null;
    },

    _cleanArticle: function() {
      const article = this._article;
      
      const toRemove = article.querySelectorAll('script, style, nav, header, footer, aside, .ad, .advertisement, .social, .share, .comment, .meta, [class*="sidebar"], [id*="sidebar"]');
      for (let i = 0; i < toRemove.length; i++) {
        toRemove[i].remove();
      }
      
      const elements = article.getElementsByTagName('*');
      for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (el.children.length === 0 && !el.textContent.trim() && el.tagName !== 'BR' && el.tagName !== 'IMG') {
          el.remove();
        }
      }
    },

    _postProcessContent: function() {
      if (!this._article) return;
      
      this._articleTitle = this._getArticleTitle();
      this._articleByline = this._getArticleByline();
      this._articleDir = this._getArticleDir();
      this._articleSiteName = this._getArticleSiteName();
    },

    _getArticleTitle: function() {
      const doc = this._doc;
      const title = doc.querySelector('title');
      if (title) return title.textContent.trim();
      
      const h1 = doc.querySelector('h1');
      if (h1) return h1.textContent.trim();
      
      return '';
    },

    _getArticleByline: function() {
      const doc = this._doc;
      const byline = doc.querySelector('[rel="author"], .author, .byline, [itemprop="author"]');
      if (byline) return byline.textContent.trim();
      return '';
    },

    _getArticleDir: function() {
      const doc = this._doc;
      const html = doc.documentElement;
      return html.getAttribute('dir') || 'ltr';
    },

    _getArticleSiteName: function() {
      const doc = this._doc;
      const siteName = doc.querySelector('[property="og:site_name"], [itemprop="name"]');
      if (siteName) return siteName.getAttribute('content') || siteName.textContent.trim();
      
      const domain = new URL(this.uri).hostname;
      return domain.replace('www.', '');
    },

    _articleData: function() {
      if (!this._article) return null;
      
      return {
        title: this._articleTitle,
        byline: this._articleByline,
        dir: this._articleDir,
        siteName: this._articleSiteName,
        textContent: this._article.textContent.trim(),
        html: this._article.innerHTML
      };
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Readability;
  } else if (typeof window !== 'undefined') {
    window.Readability = Readability;
  }
})();