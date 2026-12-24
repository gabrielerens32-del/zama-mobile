// Fill these in once with real values. Every document below uses them,
// so this is the one place to update.
export const ZAMA_LEGAL_CONTACT_EMAIL = "TODO: insert real support/legal email";
export const ZAMA_PRIVACY_EMAIL = "TODO: insert real privacy email";
export const ZAMA_BUSINESS_ADDRESS = "TODO: insert registered business address";
export const ZAMA_ACCOUNT_DELETION_URL = "TODO: insert public account-deletion page URL";
export const ZAMA_EFFECTIVE_DATE = "TODO: insert effective date";
export const ZAMA_LAST_UPDATED_DATE = "TODO: insert last updated date";

// These documents have NOT yet been reviewed by a legal professional. The app
// shows a notice on every document while this is false. Set it to true only
// after a qualified lawyer has actually reviewed and signed off the documents.
// Zama must not claim legal approval or compliance before then.
export const LEGAL_REVIEW_COMPLETED = false;
export const LEGAL_REVIEW_NOTICE =
  "This document is awaiting professional legal review and may change before Zama launches. It is not legal advice.";

export type LegalDocId =
  | "seller-declaration"
  | "prohibited-items"
  | "terms"
  | "privacy"
  | "refund-dispute"
  | "community-guidelines";

export type LegalDoc = {
  id: LegalDocId;
  title: string;
  content: string;
};

const SELLER_DECLARATION = `
# ZAMA SELLER DECLARATION & LISTING AGREEMENT

**Effective Date:** ${ZAMA_EFFECTIVE_DATE}
**Last Updated:** ${ZAMA_LAST_UPDATED_DATE}

## 1. Purpose

This Seller Declaration & Listing Agreement ("Seller Agreement") applies whenever a User lists a product for sale on Zama.

Zama operates as a **digital marketplace and technology platform** that facilitates business between Buyers and Sellers.

Zama is not the owner, manufacturer, supplier or seller of Products listed by Users and does not become a party to the underlying sale between the Buyer and Seller solely because the Transaction takes place through the Zama Platform.

By creating or publishing a Listing, the Seller confirms that they understand and accept this Seller Agreement.

## 2. Seller Declaration

By listing a Product on Zama, I declare that:

### 2.1 Right to Sell

I have the legal right, ownership or appropriate authorization to sell the Product I am listing.

I will not list Products that I have stolen, unlawfully obtained, or do not have the legal authority to sell.

### 2.2 Accurate Information

I will provide truthful and accurate information about the Product.

I will not intentionally misrepresent:

* the Product's condition;
* age;
* authenticity;
* specifications;
* size;
* colour;
* quantity;
* functionality;
* defects;
* ownership; or
* any other material information.

### 2.3 Product Images

Images and videos used in my Listing must reasonably represent the actual Product being offered.

I will not deliberately use photographs of a different Product to mislead a Buyer.

### 2.4 Defects

I will disclose material defects or problems that I know about and that could reasonably affect a Buyer's decision to purchase the Product.

### 2.5 Authenticity

Where a Product is represented as a particular brand, model, edition or authentic item, I confirm that the representation is truthful.

I will not knowingly sell counterfeit, fake or unauthorized branded Products.

## 3. Compliance With Zama's Rules

I agree to comply with:

* the Zama Terms & Conditions;
* the Zama Prohibited Items Policy;
* the Zama Refund & Dispute Policy;
* the Zama Community Guidelines; and
* applicable laws and regulations.

I understand that Zama may remove a Listing or restrict my account where the Listing or my conduct violates these requirements.

## 4. Seller's Responsibility for the Product

The Seller is responsible for the Product being offered for sale, including its:

* legality;
* ownership or authority to sell;
* authenticity;
* description;
* condition;
* quality;
* quantity;
* safety;
* packaging where applicable; and
* conformity with the Listing.

Zama provides the marketplace technology through which the Buyer and Seller can conduct business.

**Zama does not manufacture, inspect, own, supply or guarantee the Products listed by Sellers**, except where Zama separately and expressly states otherwise.

The Buyer and Seller are responsible for the underlying sale and the Product exchanged between them.

## 5. Seller's Responsibility to Complete the Transaction

Once a Seller accepts or completes a Transaction through Zama, the Seller agrees to fulfil the Transaction in accordance with the Listing and the applicable Zama policies.

The Seller must not:

* intentionally fail to provide the Product;
* substitute a materially different Product without the Buyer's agreement;
* falsely confirm a handover;
* provide a fake or empty package;
* manipulate the transaction-completion process;
* attempt to falsely trigger payment release; or
* otherwise deliberately interfere with the Transaction.

## 6. Prohibited Listings

I will not list Products prohibited under the **Zama Prohibited Items Policy** or applicable law.

If I am uncertain whether a Product may be listed, I will not publish the Listing until I have confirmed that it is permitted.

Zama may remove a Listing where it reasonably believes the Product may violate Zama's policies or applicable law.

## 7. Pricing

I am responsible for the price I set for my Product.

I agree that the price shown in my Listing must accurately represent the amount I am asking for the Product, subject to any applicable charges disclosed by Zama.

I will not intentionally manipulate prices or create misleading offers.

## 8. Availability

I will only list Products that I genuinely intend to sell.

If the Product is no longer available, I will promptly remove or update the Listing.

I will not knowingly accept a Transaction for a Product that I have already sold or cannot provide.

## 9. Multiple Listings

I may create multiple Listings where permitted by Zama.

I will not create duplicate, misleading or fraudulent Listings for the purpose of manipulating search results, prices, demand, ratings or other marketplace activity.

## 10. Communication With Buyers

I agree to communicate honestly and respectfully with Buyers.

I will not:

* harass or threaten Buyers;
* send fraudulent payment instructions;
* impersonate Zama;
* falsely claim to be a Zama employee or representative;
* attempt to obtain a Buyer's password or verification code;
* request sensitive information unnecessarily; or
* deliberately mislead a Buyer.

## 11. Payment and Transaction Process

Where Zama provides a payment process for a Transaction, I agree to follow that process.

I will not intentionally circumvent Zama's transaction process for a Transaction initiated through the Platform where doing so would undermine the transaction protections or violate Zama's Terms.

I understand that payment processing may involve third-party payment providers.

## 12. Escrow and Release of Funds

Where escrow applies, the Transaction may remain subject to Zama's escrow and completion process.

I understand that funds may not become available to me until the applicable Transaction Completion requirements have been satisfied.

I will not attempt to manipulate, falsify or bypass any QR code, PIN, delivery confirmation, Buyer confirmation or other transaction-verification mechanism used by Zama.

Once the applicable release requirements have been satisfied, the funds may be released in accordance with the Zama payment process.

## 13. Delivery or Handover

The Seller is responsible for making the Product available for the agreed delivery or collection arrangement.

The Seller must package the Product appropriately where the chosen delivery method requires packaging.

The Seller must provide the correct Product and reasonable information required for the delivery or handover.

Where a third-party courier or postal service is used, the Seller must comply with the requirements of that provider.

## 14. Meetups

Where a Buyer and Seller use Zama's meetup process, both parties must follow the applicable safety and transaction procedures.

The Seller must provide the Product described in the Listing.

The Seller must not pressure a Buyer into confirming completion before the Buyer has had the opportunity to verify the transaction in accordance with the applicable Zama process.

## 15. Disputes

If a Buyer raises a dispute regarding a Transaction, I agree to cooperate with Zama's dispute process.

I may be asked to provide evidence such as:

* photographs;
* videos;
* proof of ownership or purchase where relevant;
* delivery information;
* transaction information;
* messages;
* packaging information;
* or other relevant evidence.

I understand that providing false evidence may result in account restrictions or other action.

## 16. Refunds

Where a refund is required or approved under the Zama Refund & Dispute Policy or applicable law, I agree to cooperate with the applicable refund process.

Nothing in this Seller Agreement removes or limits a legal right or obligation that cannot lawfully be excluded.

## 17. Seller Conduct

I agree not to use Zama to:

* commit fraud;
* sell stolen property;
* sell counterfeit Products;
* deceive Buyers;
* manipulate transactions;
* manipulate ratings;
* operate fraudulent accounts;
* launder money;
* conduct unlawful activity;
* distribute prohibited Products; or
* otherwise misuse the Platform.

## 18. Account and Listing Verification

Zama may use reasonable verification measures to help maintain the integrity of the marketplace.

Verification does not constitute a guarantee by Zama that a Seller or Product is legitimate, safe, authentic or suitable for a particular Buyer.

A Seller remains responsible for the truthfulness and legality of their Listing and Transaction.

## 19. Removal of Listings

Zama may remove, restrict or disable a Listing where:

* it violates Zama's policies;
* it appears fraudulent or misleading;
* it contains prohibited Products;
* the Seller lacks required authorization;
* it creates a security or safety concern;
* it is reported by another User;
* it is required by law; or
* Zama reasonably considers action necessary to protect the Platform or its Users.

## 20. Seller Account Restrictions

Zama may restrict, suspend or terminate a Seller account where there is a reasonable basis to believe that the Seller has:

* violated these Terms;
* repeatedly violated Listing requirements;
* engaged in fraud;
* sold prohibited Products;
* misrepresented Products;
* manipulated Transactions;
* abused other Users; or
* otherwise misused Zama.

Where appropriate and permitted by law, Zama may provide the Seller with information about the restriction and an opportunity to resolve the issue.

## 21. Seller Taxes and Legal Obligations

The Seller is responsible for determining and complying with any tax, licensing, registration, consumer, product-safety, import, export or other legal obligations applicable to the Seller or the Products being sold.

Zama does not provide tax or legal advice to Sellers.

## 22. Seller Content

By submitting a Listing, the Seller grants Zama permission to display and process the Listing information, photographs, videos and other content as reasonably necessary to operate the marketplace.

The Seller confirms that they have the necessary rights to submit the content.

The Seller remains responsible for content they upload.

## 23. No Guarantee by Zama

The Seller acknowledges that Zama provides the technology and marketplace environment for Users to conduct business.

Zama does not guarantee:

* the quality of a Product;
* the condition of a Product;
* the authenticity of a Product;
* the Seller's ownership of a Product;
* that a Buyer will be satisfied with a Product;
* that every Transaction will be completed;
* or that every Listing is accurate.

The Buyer and Seller are responsible for assessing the Product and conducting the underlying transaction in accordance with applicable law.

## 24. Acceptance

By selecting **"I Agree"**, **"Publish Listing"**, **"List Product"**, or another equivalent electronic acceptance option, the Seller confirms that:

> **I have read and agree to the Zama Seller Declaration & Listing Agreement. I confirm that the Product I am listing is permitted, that I have the right or authorization to sell it, and that the information in my Listing is accurate and truthful.**

The electronic acceptance may be recorded by Zama as evidence of the Seller's acceptance.

## 25. Relationship With Zama Terms

This Seller Agreement forms part of the Zama Terms & Conditions.

If there is a conflict between this Seller Agreement and another Zama policy, the applicable provision will be interpreted consistently with applicable Namibian law and the specific purpose of the relevant policy.

## 26. Contact

For questions relating to Seller Listings or this Seller Agreement, Users may contact Zama through the official contact details provided in the Zama application or official Zama website.

**Zama**

**Email:** ${ZAMA_LEGAL_CONTACT_EMAIL}

**Country:** Namibia

**END OF SELLER DECLARATION & LISTING AGREEMENT**
`;

const PROHIBITED_ITEMS = `
# ZAMA PROHIBITED ITEMS POLICY

**Effective Date:** ${ZAMA_EFFECTIVE_DATE}
**Last Updated:** ${ZAMA_LAST_UPDATED_DATE}

## 1. Purpose

Zama is a digital marketplace platform that allows Users to buy and sell permitted Products.

This Prohibited Items Policy explains what Products and Listings may not be offered through Zama.

Zama's purpose is to provide a platform for Users to conduct legitimate business with one another.

**Zama is not the seller, manufacturer, owner or supplier of Products listed by Users.** Sellers remain responsible for the legality, ownership, authenticity, safety and condition of the Products they list.

## 2. General Rule

A Product must not be listed on Zama if:

* it is illegal to possess, sell, purchase or distribute;
* the Seller does not have the right or authorization to sell it;
* it is stolen or unlawfully obtained;
* it is counterfeit or deliberately misrepresented;
* it creates an unreasonable safety risk;
* it violates applicable law;
* it violates another Zama policy; or
* it falls into one of the prohibited categories below.

Zama may remove a Listing or restrict an account where it reasonably believes that a Product violates this Policy.

## 3. Stolen or Illegally Obtained Property

The following are prohibited:

* stolen Products;
* unlawfully obtained property;
* property that the Seller knows or reasonably should know is stolen;
* stolen identification documents;
* stolen bank cards;
* stolen mobile phones where the Seller cannot legitimately establish ownership; and
* other property unlawfully obtained.

## 4. Weapons

Zama does not permit Listings for weapons or items whose primary purpose is to cause serious physical harm.

This includes, where applicable:

* firearms;
* ammunition;
* explosives;
* grenades;
* illegal weapons;
* weapon components where their sale is restricted;
* prohibited knives or blades;
* tasers or other prohibited electrical weapons;
* weapon accessories where their sale is restricted; and
* other weapons prohibited by applicable law.

Users must comply with all applicable Namibian laws relating to weapons.

## 5. Drugs and Illegal Substances

The following are prohibited:

* illegal drugs;
* recreational drugs where prohibited by law;
* drug manufacturing materials intended for illegal drug production;
* illegal controlled substances;
* substances offered for unlawful consumption; and
* products intended to facilitate illegal drug activity.

## 6. Prescription and Restricted Medicines

Users may not list:

* prescription medicines;
* controlled medicines;
* restricted medicines;
* medicines obtained unlawfully;
* medicines requiring professional authorization where the Seller does not have the required authorization; or
* medicines presented with misleading medical claims.

Ordinary permitted over-the-counter health products may only be listed where their sale is lawful and the Listing does not make prohibited or misleading claims.

## 7. Counterfeit and Fake Products

Zama prohibits counterfeit Products and unauthorized replicas presented as genuine Products.

This includes:

* fake branded clothing;
* fake shoes;
* fake handbags;
* fake watches;
* fake electronics;
* counterfeit cosmetics;
* counterfeit accessories;
* fake identification of a brand or manufacturer; and
* Products using another company's trademarks without authorization where prohibited.

A Seller must not describe a counterfeit Product as genuine.

## 8. Fraudulent Documents and Identification

The following are prohibited:

* fake identification documents;
* forged certificates;
* forged licenses;
* fake permits;
* fake academic documents;
* forged financial documents;
* fake bank statements;
* fraudulent tickets;
* documents created for identity fraud; and
* other documents intended to deceive or facilitate unlawful activity.

## 9. Financial Fraud and Financial Instruments

Users may not list or offer:

* stolen bank cards;
* compromised financial accounts;
* hacked accounts;
* fraudulent payment instruments;
* counterfeit money;
* financial credentials;
* stolen payment information;
* accounts obtained through fraud; or
* Products or services intended to facilitate financial fraud.

## 10. Personal Information

Users may not sell, trade or publicly list another person's private personal information without lawful authorization.

This includes:

* identity information;
* passwords;
* authentication codes;
* private telephone numbers obtained without permission;
* private addresses;
* bank account credentials;
* payment-card information;
* private photographs;
* private documents; and
* other sensitive personal information.

## 11. Hacking, Malware and Cyber-Abuse Products

Zama does not permit Products primarily intended to facilitate unauthorized access, cyber abuse or malicious activity.

This includes:

* malware;
* ransomware;
* stolen credentials;
* password databases;
* phishing kits;
* hacking services;
* spyware intended for unauthorized surveillance;
* tools sold specifically to compromise accounts or systems; and
* other products or materials whose primary purpose is unlawful cyber activity.

## 12. Dangerous Chemicals and Toxic Materials

Users may not list dangerous substances where their sale or distribution through the Platform is prohibited or presents an unreasonable safety risk.

This includes, where applicable:

* illegal poisons;
* prohibited toxic substances;
* dangerous chemicals;
* materials intended for unlawful manufacture of hazardous substances;
* improperly packaged hazardous materials; and
* substances prohibited by applicable law.

## 13. Explosives and Incendiary Materials

Zama prohibits:

* explosives;
* explosive components where prohibited;
* grenades;
* incendiary devices;
* homemade explosive devices;
* materials offered for the construction of unlawful explosives; and
* other prohibited explosive materials.

## 14. Adult and Sexual Content

Zama does not permit Listings containing pornographic or explicit sexual material.

Users may not use Zama to sell or distribute:

* pornography;
* explicit sexual videos;
* explicit sexual photographs;
* sexual exploitation material;
* sexual content involving minors; or
* other unlawful sexual content.

Any sexual content involving minors is strictly prohibited and may be reported to the relevant authorities where required.

## 15. Child Exploitation

Zama has zero tolerance for content or Products involving the sexual exploitation or abuse of children.

Users must never upload, sell, request or distribute:

* child sexual abuse material;
* sexualized images of minors;
* sexual services involving minors; or
* Products or content intended to facilitate exploitation of children.

Such activity may be reported to relevant authorities.

## 16. Human Exploitation

Users may not use Zama to facilitate:

* human trafficking;
* forced labour;
* exploitation;
* slavery;
* sexual exploitation; or
* other unlawful exploitation of people.

## 17. Endangered Wildlife and Illegal Animal Products

Users may not list Products obtained through unlawful wildlife trafficking or involving protected or endangered species where prohibited by law.

This may include:

* illegally obtained wildlife;
* protected animal parts;
* illegal ivory;
* products made from protected species;
* illegally obtained animal skins; and
* other prohibited wildlife products.

## 18. Dangerous Animals

Zama may prohibit Listings involving the sale or transfer of dangerous or restricted animals where the transaction is unlawful or presents an unreasonable safety risk.

Users must comply with applicable animal-welfare, veterinary and wildlife laws.

## 19. Recalled or Unsafe Products

Users must not knowingly list Products that have been recalled or identified as unsafe where the Product may pose a serious risk to consumers.

Where applicable, Sellers should disclose known safety defects or recalls.

Zama may remove Listings that appear to present significant safety concerns.

## 20. Hazardous or Unsafe Electrical Products

Products that create an unreasonable electrical or fire risk may be removed.

Sellers must not knowingly list:

* dangerously modified electrical equipment;
* unsafe electrical wiring;
* counterfeit electrical safety products;
* defective chargers presenting a serious safety risk; or
* other electrical Products that are unlawfully or dangerously modified.

## 21. Alcohol and Tobacco

Listings for regulated age-restricted Products may be prohibited or restricted depending on applicable law and Zama's Platform requirements.

This may include:

* alcohol;
* cigarettes;
* tobacco;
* nicotine products;
* vaping products; and
* other regulated age-restricted substances.

Zama may prohibit these categories even where a particular transaction might otherwise be lawful.

## 22. Stolen or Compromised Digital Accounts

Users may not sell or transfer accounts that were:

* stolen;
* hacked;
* fraudulently obtained;
* created using another person's identity; or
* obtained through unauthorized access.

This includes compromised:

* social media accounts;
* email accounts;
* gaming accounts;
* financial accounts;
* streaming accounts; and
* other digital accounts.

## 23. Academic Fraud

Zama prohibits Products or Listings intended to facilitate academic fraud.

This includes:

* fake certificates;
* forged academic records;
* fake qualifications;
* examination papers obtained unlawfully;
* impersonation services;
* services or Products designed to facilitate cheating; and
* other fraudulent academic documents.

## 24. Fraudulent Tickets and Passes

Users may not list:

* counterfeit tickets;
* stolen tickets;
* fake event passes;
* fraudulent access credentials; or
* tickets that the Seller does not have the legal right to sell.

## 25. Government and Official Property

Users may not list government property or official items that are not legally available for private sale.

This may include:

* official identification documents;
* government-issued credentials;
* government property obtained unlawfully;
* official uniforms where their sale or use is restricted; and
* other protected government materials.

## 26. Financial Schemes and Illegal Opportunities

Zama may remove Listings promoting:

* fraudulent investment schemes;
* pyramid schemes;
* Ponzi schemes;
* fake employment opportunities;
* fraudulent loans;
* money-multiplication schemes;
* scams;
* illegal gambling;
* or other deceptive financial opportunities.

## 27. Products That Encourage Illegal Activity

A Product or Listing may be removed where its primary purpose is to facilitate illegal activity.

This includes Products marketed specifically for:

* theft;
* fraud;
* evading law enforcement;
* unauthorized access;
* identity theft;
* payment fraud;
* vandalism; or
* other unlawful activity.

## 28. Misleading Products

Sellers must not create Listings that deliberately mislead Buyers.

Examples include:

* advertising a Product that does not exist;
* using fake photographs;
* advertising one Product while delivering another;
* falsely claiming a Product is new;
* falsely claiming a Product is authentic;
* hiding significant known defects; or
* using a misleading Product title or description.

## 29. Services

Zama is primarily a marketplace for Products.

Users must not use a Product Listing to disguise a prohibited service, unlawful activity or transaction.

Where Zama introduces separate service-related features, those features may be governed by additional rules.

## 30. Zama's Right to Review Listings

Zama may review, restrict, remove or disable Listings where it reasonably believes they may violate:

* this Policy;
* the Zama Terms & Conditions;
* applicable law;
* safety requirements;
* payment requirements; or
* other Platform rules.

Removal of a Listing does not necessarily mean that Zama has determined that the Seller committed an offence.

## 31. Reporting a Prohibited Listing

Users are encouraged to report Listings they believe violate this Policy.

A report may include:

* the Listing;
* the reason for the report;
* supporting information; and
* other relevant evidence.

Zama may investigate reports and take appropriate action.

## 32. Seller Responsibility

The Seller remains responsible for ensuring that their Product is lawful and permitted.

Zama acts as a platform to enable Users to conduct business.

**Zama is not responsible for the Products themselves.**

The Seller is responsible for:

* ownership;
* legality;
* authenticity;
* condition;
* safety;
* description;
* compliance with applicable law; and
* lawful completion of the sale.

## 33. Policy Enforcement

Depending on the circumstances, Zama may:

* remove a Listing;
* prevent a Listing from being published;
* restrict account functionality;
* suspend an account;
* terminate an account;
* restrict Transactions;
* hold or restrict transaction processing where permitted and necessary;
* cooperate with payment or delivery providers; or
* report suspected unlawful activity to appropriate authorities where required or permitted by law.

## 34. Changes to This Policy

Zama may update this Prohibited Items Policy as the Platform develops, new Product categories are introduced, or legal and safety requirements change.

The updated version will show a revised **Last Updated** date.

## 35. Contact

For questions or reports relating to prohibited Products:

**Zama**

**Email:** ${ZAMA_LEGAL_CONTACT_EMAIL}

**Country:** Namibia

**END OF ZAMA PROHIBITED ITEMS POLICY**
`;

const TERMS = `
# ZAMA TERMS & CONDITIONS

**Effective Date:** ${ZAMA_EFFECTIVE_DATE}
**Last Updated:** ${ZAMA_LAST_UPDATED_DATE}

## 1. Introduction

Welcome to **Zama**.

Zama is a digital marketplace platform that enables users in Namibia to discover, list, buy and sell permitted products through the Zama application and related services.

These Terms & Conditions ("Terms") govern your access to and use of Zama, including your account, listings, purchases, sales, payments, escrow transactions, delivery arrangements, communications and other services provided through the platform.

By creating an account, accessing Zama, listing a product, purchasing a product or otherwise using the platform, you agree to be bound by these Terms and the policies incorporated into them.

If you do not agree with these Terms, you must not use Zama.

## 2. Definitions

For purposes of these Terms:

**"Zama", "we", "us" or "our"** means the operator of the Zama platform.

**"User", "you" or "your"** means any person who accesses or uses Zama.

**"Buyer"** means a User who purchases or attempts to purchase a product through Zama.

**"Seller"** means a User who lists or offers a product for sale through Zama.

**"Listing"** means a product advertisement or offer created by a Seller on Zama.

**"Product"** means an item offered for sale through Zama.

**"Transaction"** means a purchase or sale initiated through Zama.

**"Escrow"** means the transaction-holding process used by Zama to manage funds between payment and completion of an eligible transaction.

**"Transaction Completion"** means the point at which the requirements for releasing funds under Zama's transaction system have been satisfied.

**"Platform"** means the Zama mobile application, website, systems, APIs and related services.

**"Policies"** means these Terms together with the Seller Declaration / Listing Agreement, Privacy Policy, Prohibited Items Policy, Refund & Dispute Policy and Community Guidelines.

## 3. Eligibility

You may use Zama only if you are legally capable of entering into agreements under applicable law.

You must provide truthful and accurate information when creating and maintaining your account.

If Zama requires age, identity, account, payment or other verification for a particular feature, you must provide the information reasonably required for that verification.

You must not create an account using another person's identity or information without lawful authorization.

Zama may restrict access to certain features where verification or legal requirements have not been satisfied.

## 4. Account Registration and Security

You are responsible for maintaining the confidentiality of your account credentials.

You must not:

* share your password with another person;
* allow another person to operate your account without authorization;
* impersonate another person;
* create fraudulent or duplicate accounts;
* provide false information;
* attempt to gain unauthorized access to another account; or
* use another person's account.

You must notify Zama if you believe your account has been compromised.

Zama may suspend or restrict an account where there is a reasonable basis to believe that the account is being used fraudulently, unlawfully or in violation of these Terms.

## 5. The Zama Marketplace

Zama provides the technology and marketplace environment through which Users can discover and transact for permitted products.

Unless expressly stated otherwise, Zama is not the manufacturer, owner, importer, distributor or physical seller of products listed by Users.

The Seller is responsible for the product being offered and for complying with all applicable laws and regulations.

A Listing does not constitute an endorsement by Zama of the Seller or the Product.

The contract of sale for a Product is between the Buyer and the Seller. Buyers and Sellers are independent of each other and of Zama, and Zama acts only as a marketplace intermediary that connects them.

Zama may review, remove, restrict or refuse Listings that violate these Terms, the Policies or applicable law.

## 6. Seller Responsibilities

A Seller represents and agrees that:

1. The Seller has the legal right or lawful authority to sell the Product.
2. The Product is accurately described.
3. Images and other information used in the Listing accurately represent the Product.
4. The Seller will not knowingly conceal material defects.
5. The Seller will not list stolen, counterfeit, prohibited or unlawfully obtained Products.
6. The Seller will comply with the Zama Prohibited Items Policy.
7. The Seller will honour a completed Transaction in accordance with the Listing and applicable Zama policies.
8. The Seller will provide the Product that the Buyer purchased.
9. The Seller will not deliberately manipulate, falsify or interfere with Zama's transaction system.
10. The Seller will not attempt to circumvent Zama's payment or transaction process in order to avoid Zama's applicable fees or protections.

Additional Seller obligations are contained in the **Zama Seller Declaration / Listing Agreement**.

## 7. Listings

A Seller must provide sufficient and accurate information for a Buyer to understand the Product before purchasing it.

Depending on the Listing requirements, this may include:

* Product name;
* description;
* condition;
* price;
* quantity;
* size;
* colour;
* relevant specifications;
* photographs or videos; and
* other information requested by Zama.

A Seller must update or remove a Listing when the Product is no longer available.

A Seller must not create misleading Listings, duplicate Listings intended to manipulate the marketplace, fake offers or deceptive advertisements.

Zama may remove Listings that are inaccurate, misleading, prohibited, fraudulent or otherwise inconsistent with the platform's requirements.

## 8. Product Pricing

The Seller is responsible for setting the price of a Product.

The price presented to the Buyer must accurately represent the amount payable for the Product, together with any applicable delivery charges, platform charges or other disclosed charges.

Zama may display applicable charges separately before the Buyer confirms a Transaction.

Where applicable, Users will be given an opportunity to review the Transaction before final confirmation.

## 9. Purchases

When a Buyer selects a Product and proceeds through the Zama purchasing process, the Buyer must review the relevant Transaction information before confirming the purchase.

The Buyer is responsible for ensuring that:

* the selected Product is correct;
* the quantity is correct;
* the price is understood;
* delivery or collection arrangements are understood; and
* the Transaction information is accurate.

A Transaction may be subject to payment authorization and other applicable verification requirements.

## 10. Payments

Zama may use third-party payment providers to process payments.

Users must provide accurate payment information and comply with the applicable requirements of the payment provider.

Zama does not store or control payment-card credentials except to the extent expressly stated in the Privacy Policy and permitted by the relevant payment infrastructure.

Payment status may be confirmed through the payment provider's systems and/or Zama's transaction systems.

A payment that has not been successfully confirmed may not be treated as a completed payment.

Zama currently supports the following payment methods for eligible Transactions:

* **Cash**, paid directly by the Buyer to the Seller at handover. Zama does not hold or guarantee cash payments. A cash Transaction must still be recorded in Zama, and Zama calculates the commission that applies to it. The Seller owes that commission to Zama, as set out in the section on Fees and Commission; and
* **EFT (bank transfer)**, paid by the Buyer into a Zama business bank account using the payment reference shown in the app. The Buyer may be asked to send proof of payment to Zama through WhatsApp. An EFT payment is only treated as received once Zama has confirmed the funds in its bank account, and Zama may delay or reject confirmation where a payment cannot be verified.

Additional payment methods may be introduced over time.

## 11. Escrow and Release of Payment

Where a Buyer pays Zama by EFT, Zama holds the payment until the Buyer authorises its release to the Seller.

**The Buyer authorises the release by giving the Seller their meetup QR code or PIN.** Buyers should inspect the Product before doing so. Zama does not release the Seller's money without the Buyer's explicit authorisation.

**No period of time, including any dispute or waiting period, ever causes a payment to be released automatically.** If the Buyer does not authorise the release, the payment stays held until the Transaction is cancelled, refunded or resolved under the Refund & Dispute Policy.

Once the Buyer has authorised the release, Zama credits the Seller's Zama wallet with the Seller's share, after deducting Zama's commission, and may then pay it out to the Seller.

Cash payments are not held by Zama.

Users must not attempt to manipulate, bypass, falsify or interfere with the escrow or transaction-verification process, and must not ask or pressure another User to hand over a meetup code before that User is satisfied.

## 12. Delivery and Collection

Where delivery is available, delivery may be provided by Zama, a third-party logistics provider, courier, postal service or other approved delivery partner.

The applicable delivery provider, delivery fee, estimated delivery period and delivery conditions may be displayed before the Buyer confirms the Transaction.

Delivery times may be affected by circumstances outside Zama's reasonable control, including weather, transport disruptions, public holidays, remote locations, operational delays and events affecting a delivery provider.

Where a Buyer and Seller arrange an approved meetup or collection, both parties must follow Zama's applicable safety and transaction procedures.

## 13. Transaction Completion

A Transaction is considered completed when the applicable completion requirements have been satisfied.

Depending on the Transaction, this may include:

* successful payment;
* delivery confirmation;
* collection confirmation;
* QR verification;
* PIN verification;
* Buyer confirmation.

For a Transaction in which the Buyer has paid Zama, the Buyer's authorisation is always required before the Seller is paid. A Transaction is never completed, and the Seller is never paid, merely because time has passed.

Users must not falsely confirm receipt, delivery or completion.

## 14. Refunds, Cancellations and Disputes

Refunds, cancellations and disputes are governed by the **Zama Refund & Dispute Policy**.

Nothing in these Terms is intended to remove or limit a consumer right that cannot lawfully be excluded under applicable Namibian law.

Where a refund is approved, the method and timing of the refund may depend on the payment provider, banking system and circumstances of the Transaction.

Zama may request evidence from Buyers and Sellers when investigating a dispute.

Evidence may include:

* photographs;
* videos;
* Listing information;
* payment records;
* delivery information;
* messages or communications through Zama;
* QR/PIN verification records;
* timestamps;
* transaction records; and
* other relevant information.

## 14A. Fees and Commission

Zama charges the Seller a commission on a successful Transaction:

* **15%** of the sale price on ordinary marketplace sales; and
* **5%** of the sale price on food sales.

For EFT payments, Zama deducts its commission before crediting the Seller's share. For cash Transactions, which Zama does not hold, the Seller owes the commission to Zama. Zama may recover it from the Seller's Zama balance, including from the proceeds of later sales, or from a payment made by the Seller.

Commission rates and any other fees are shown in the app and may change. A change does not affect a Transaction that has already been agreed.

Sellers must not avoid Zama's commission by completing a Transaction outside the platform.

## 14B. Zama Inspections

Inspections are optional. A Buyer may buy an item without requesting one.

A Buyer may request an inspection of eligible items, currently devices and furniture, for **N$50**. The inspection fee is separate from the purchase price and from Zama's commission, and it includes the Agent's transport.

An inspection is carried out by a Zama Agent, who records the item's condition by completing a checklist, writing their findings and taking photographs. Zama reviews the report before the INSPECTED badge appears on a Listing.

**An inspection describes the actual condition of the item when the Agent saw it. There is no pass or fail result, and an inspection is not a guarantee of quality, authenticity or fitness for purpose.** The Buyer reads the report and decides whether they are comfortable buying. The Seller remains responsible for the accuracy of their Listing.

Once approved, an inspection report can be viewed by other Buyers without paying another inspection fee.

An inspection applies only to the Product as it was inspected. It stops being valid if the title, description, category or photographs of the Listing are changed. A change of price does not affect it. A new or relisted item needs a new inspection.

**Refunds.** The fee for a completed inspection is non-refundable. If the Seller removes the item, or it is no longer available, before the inspection has taken place, the Buyer receives a full refund of the N$50.

## 14C. Zama Agents

Zama Agents are individuals approved and managed by Zama. Zama alone recruits, verifies and assigns Agents, and there is no public application process.

Agents carry out inspections and may help Zama with other tasks that Zama assigns. An Agent acts for Zama, and not for the Buyer or the Seller. An Agent must record their findings honestly and must not inspect a Listing in which they are involved as a buyer or seller.

An Agent receives N$50 for each inspection they complete, whatever condition the item is found to be in. If an inspected item later sells, the Agent receives 30% of Zama's marketplace commission on that sale. Agent commission is paid only once Zama has collected the relevant commission.

Zama may suspend or remove an Agent at any time.

## 15. Prohibited Products and Activities

Users must comply with the **Zama Prohibited Items Policy**.

Users must not use Zama to sell, purchase, advertise, facilitate or distribute products or services that are prohibited by Zama policy or applicable law.

Users must not use Zama for:

* fraud;
* theft;
* money laundering;
* scams;
* identity theft;
* unauthorized financial activity;
* trafficking in prohibited goods;
* counterfeit goods;
* stolen property;
* or other unlawful activities.

Zama may remove prohibited Listings and take appropriate action against accounts involved.

## 16. User Conduct

Users must interact with other Users respectfully and lawfully.

Users must not:

* threaten or harass other Users;
* use hate speech or abusive conduct;
* impersonate another person;
* publish another person's private information without authorization;
* intentionally deceive another User;
* manipulate ratings or reviews;
* spam other Users;
* attempt to scam another User;
* interfere with Zama's systems; or
* use Zama for unlawful purposes.

The **Zama Community Guidelines** provide additional requirements.

## 17. Communication and Contact Information

Zama may provide communication features for Users to facilitate Transactions.

Users must not use Zama communication tools to:

* distribute malicious software;
* send spam;
* harass others;
* solicit fraudulent payments;
* distribute prohibited material;
* or circumvent Zama's transaction protections.

Zama may take action where communications are reported or where necessary to investigate fraud, abuse, safety issues or violations of these Terms, subject to applicable law and the Privacy Policy.

## 18. Ratings and Reviews

Where ratings and reviews are available, Users must provide honest and genuine feedback based on their actual experience.

Users must not:

* create fake reviews;
* pay or offer benefits for misleading reviews;
* manipulate ratings;
* threaten another User to obtain a review;
* impersonate another User; or
* submit reviews unrelated to the actual Transaction.

Zama may remove reviews that violate these requirements.

## 19. Intellectual Property

The Zama name, logo, software, interface, designs, graphics, trademarks and other platform materials belong to Zama or its respective licensors unless otherwise stated.

Users may not copy, reproduce, modify, distribute, reverse engineer, sell or commercially exploit Zama's proprietary materials without authorization.

By uploading photographs, videos, descriptions or other Listing content, you grant Zama a non-exclusive, worldwide, royalty-free licence to use, reproduce, display and process that content as reasonably necessary to operate, promote and improve the Zama platform, subject to applicable law and the Privacy Policy.

You remain responsible for ensuring that you have the necessary rights to content you upload.

## 20. Privacy and Personal Information

Zama's collection and use of personal information is governed by the **Zama Privacy Policy**.

By using Zama, you acknowledge that information may be processed as described in that Privacy Policy.

Users must not collect, misuse or disclose another User's personal information obtained through Zama for unauthorized purposes.

## 21. Third-Party Services

Zama may use third-party providers for services such as:

* payment processing;
* identity or account verification;
* cloud hosting;
* notifications;
* SMS;
* delivery;
* analytics;
* security; and
* other technical services.

Third-party services may have their own terms and privacy policies.

Zama is not responsible for the independent acts or omissions of third-party providers except where responsibility cannot lawfully be excluded.

## 22. Availability of the Platform

Zama aims to provide a reliable service but does not guarantee that the Platform will always be available, uninterrupted or error-free.

The Platform may temporarily be unavailable because of:

* maintenance;
* updates;
* technical failures;
* network problems;
* payment-provider interruptions;
* cybersecurity incidents;
* third-party service interruptions; or
* circumstances outside Zama's reasonable control.

Zama may modify, suspend or discontinue features where reasonably necessary.

## 23. Fraud, Security and Account Restrictions

Zama may investigate activity that appears fraudulent, abusive, unsafe or unlawful.

Where appropriate, Zama may:

* suspend an account;
* restrict transactions;
* remove Listings;
* delay a transaction while investigating an issue;
* prevent further use of particular features;
* require additional verification;
* preserve relevant transaction records; or
* take other lawful measures necessary to protect Users and the Platform.

Where funds are affected by a dispute, fraud investigation, chargeback or legal requirement, release may be delayed to the extent reasonably necessary.

## 24. User Responsibility

Users are responsible for their own actions, Listings, purchases, communications and Transactions.

A Seller remains responsible for the legality, authenticity, condition and accuracy of the Products they list.

A Buyer remains responsible for reviewing a Listing and the Transaction information before purchasing, and should inspect a Product before authorising the release of payment for it.

Users should take reasonable precautions when meeting another User or receiving/delivering a Product.

## 25. Zama's Role

Zama provides a technology platform connecting Buyers and Sellers.

Except where Zama expressly acts as a seller, buyer, delivery provider or other contracting party for a particular service, Zama does not become the owner of Products merely because they are listed on the Platform.

Zama does not guarantee that every User will complete a Transaction, that every Product will meet a Buyer's expectations, or that every Listing is accurate.

Zama does not guarantee the quality of any Product. An inspection, a verification, a badge or a rating is information to help a User decide. It is not a guarantee.

Zama may provide transaction protection and dispute-management mechanisms as described in the applicable Policies.

## 26. Limitation of Liability

To the extent permitted by applicable law, Zama will not be responsible for losses arising solely from:

* inaccurate information supplied by a User;
* unlawful conduct by another User;
* Products supplied by a Seller;
* a User's failure to follow safety or transaction procedures;
* third-party services outside Zama's reasonable control;
* network or telecommunications failures;
* or events outside Zama's reasonable control.

Nothing in these Terms excludes or limits liability where such exclusion or limitation is prohibited by applicable law.

Nothing in these Terms removes consumer rights that cannot legally be excluded.

## 27. Indemnity

To the extent permitted by law, a User may be responsible for losses, claims, costs or expenses suffered by Zama as a result of the User's:

* breach of these Terms;
* fraudulent or unlawful activity;
* misuse of the Platform;
* infringement of another person's rights; or
* violation of applicable law.

This clause does not limit rights that a User has under applicable consumer-protection law.

## 28. Suspension and Termination

A User may stop using Zama at any time.

Zama may suspend or terminate an account where reasonably necessary because of:

* a serious or repeated violation of these Terms;
* fraud;
* unlawful activity;
* misuse of the Platform;
* security concerns;
* abuse of other Users;
* or other circumstances permitted by law.

Where appropriate, Zama may provide notice or an opportunity to resolve the issue before termination.

Termination does not automatically cancel obligations relating to Transactions already entered into.

## 29. Changes to These Terms

Zama may update these Terms from time to time.

Where a change materially affects Users, Zama may provide notice through the Platform or another appropriate method.

The updated Terms will identify the effective date.

Continued use of Zama after the effective date of updated Terms may constitute acceptance of the updated Terms to the extent permitted by law.

## 30. Electronic Acceptance

By selecting an acceptance button, checkbox or other electronic acceptance mechanism, or by otherwise using Zama after being presented with these Terms, you may indicate your agreement to these Terms.

Electronic records of acceptance may be retained by Zama as evidence of the agreement.

The Electronic Transactions Act, 2019 recognizes electronic transactions and electronic signatures/data messages within its framework.

## 31. Governing Law

These Terms are governed by the laws of the **Republic of Namibia**, subject to any mandatory rights or protections applicable to a User under Namibian law.

Nothing in these Terms prevents a consumer from exercising a mandatory legal right or pursuing a remedy available under applicable law.

## 32. Dispute Resolution

Zama encourages Users to first attempt to resolve Transaction disputes through Zama's internal dispute process.

Where a dispute cannot be resolved through Zama, the parties may pursue any remedies available under applicable Namibian law.

Nothing in this clause prevents a consumer from exercising a statutory right or making a complaint to a competent authority where applicable.

## 33. Severability

If any provision of these Terms is found to be unlawful, invalid or unenforceable, that provision will be interpreted or modified to the minimum extent necessary where legally permitted, and the remaining provisions will continue to apply.

## 34. Entire Agreement

These Terms together with the Zama Seller Declaration / Listing Agreement, Privacy Policy, Prohibited Items Policy, Refund & Dispute Policy and Community Guidelines constitute the principal Zama policies governing use of the Platform.

Additional terms may apply to particular services or Transactions where disclosed to the User.

## 35. Contact

For questions, complaints, legal notices or support relating to these Terms, Users may contact Zama through the official contact details provided within the Zama application and official Zama website.

**Zama**

**Email:** ${ZAMA_LEGAL_CONTACT_EMAIL}

**Business/Legal Address:** ${ZAMA_BUSINESS_ADDRESS}

**Country:** Namibia

**END OF TERMS & CONDITIONS**
`;

const PRIVACY = `
# ZAMA PRIVACY POLICY

**Effective Date:** ${ZAMA_EFFECTIVE_DATE}
**Last Updated:** ${ZAMA_LAST_UPDATED_DATE}

## 1. Introduction

This Privacy Policy explains how **Zama** collects, uses, stores, protects and shares information when you use the Zama mobile application, website and related services.

Zama is a digital marketplace platform that allows users to buy and sell permitted products.

Zama takes privacy and the protection of personal information seriously.

By creating an account or using Zama, you acknowledge the practices described in this Privacy Policy.

## 2. Information We Collect

We collect information that is necessary to operate, secure and improve Zama.

The information we collect may include the following.

### 2.1 Account Information

When you create an account, we collect:

* your mobile phone number, which is verified by a one-time code sent by SMS;
* your name;
* your city or town;
* your profile picture, if you choose to upload one; and
* account status and verification information.

Zama does not use passwords. You sign in with your phone number and a one-time verification code, so you must keep those codes private and never share them with anyone, including anyone claiming to be from Zama.

### 2.2 Verification Information

Where Zama requires identity or account verification for a particular feature, we may collect the information or documents submitted for that purpose, along with the verification status.

Verification information is used only for the purpose for which it was collected, including account verification, fraud prevention and marketplace security.

### 2.3 Profile Information

Users may provide information for their Zama profile, including:

* profile photographs;
* name;
* city or town;
* listings;
* ratings and reviews; and
* other information the User chooses to make available through the Platform.

Users should not publish unnecessary private or sensitive information in public profile areas or Listings.

## 3. Listing Information

When a User creates a Listing, Zama may collect and store information such as:

* Product name;
* Product description;
* Product price;
* Product condition;
* size;
* colour;
* quantity;
* photographs;
* videos;
* category;
* location information supplied for the Listing;
* Listing status;
* the seller's ownership declaration and the time it was accepted; and
* Transaction-related information.

Listing information may be displayed to other Zama Users so that Buyers can evaluate Products offered for sale.

## 4. Transaction Information

When a User buys or sells through Zama, we may process information relating to the Transaction, including:

* Buyer and Seller account identifiers;
* Product information;
* transaction amount;
* payment status;
* transaction status;
* order information;
* delivery or collection information;
* escrow status;
* completion status;
* refund information;
* dispute information;
* QR or PIN transaction verification information;
* timestamps; and
* other information necessary to process and protect the Transaction.

## 5. Payment Information

Payments may be processed through third-party payment providers.

Depending on the payment method used, Zama may receive information such as:

* payment confirmation;
* transaction reference;
* payment status;
* amount;
* payment method;
* refund status; and
* payout status.

Payment-card or banking credentials may be handled directly by the applicable payment provider rather than stored by Zama.

The exact information processed will depend on the payment provider and payment method integrated into Zama.

If you pay by EFT (bank transfer), payment is made to a Zama business bank account and you may be asked to send proof of payment to Zama through WhatsApp. Proof of payment can contain bank account details and transaction information, so please only send what is needed to confirm the payment. Messages sent through WhatsApp are also subject to WhatsApp's own terms and privacy policy.

Cash payments are made directly between Buyer and Seller at handover and are not processed through Zama.

## 6. Communications

Where Zama provides communication or notification functionality, we may process information necessary to deliver:

* transaction notifications;
* account notifications;
* security notifications;
* verification messages;
* purchase and sale updates;
* delivery updates;
* dispute notifications;
* system messages; and
* other service-related communications.

Where SMS or push-notification providers are used, relevant information may be shared with those providers to deliver the requested communication.

## 7. Device and Technical Information

When you use Zama, technical information may be automatically generated or collected by the Platform or its service providers.

Depending on the features enabled, this may include:

* device type;
* operating system;
* application version;
* IP address;
* network information;
* device identifiers;
* crash and diagnostic information;
* authentication information;
* security information; and
* information concerning interactions with the Platform.

This information may be used to maintain security, troubleshoot problems, prevent abuse and improve the Platform.

## 8. Location Information

Zama may process location information where a feature requires it, such as displaying relevant marketplace or delivery information.

Currently, Zama uses the city or town that you select, not your device's GPS location.

Where location access is requested from a device in future, the relevant device permissions and operating-system controls will apply.

Zama will not claim to collect precise location information unless the applicable feature actually requires and obtains such information.

Users should review device permission settings and only grant location access where they are comfortable doing so.

## 9. How We Use Information

Zama may use information to:

* create and manage accounts;
* authenticate Users;
* verify accounts;
* process Listings;
* facilitate purchases and sales;
* process payments;
* operate escrow and transaction systems;
* verify transaction completion;
* facilitate delivery;
* provide notifications;
* prevent fraud and scams;
* investigate disputes;
* maintain Platform security;
* detect abuse;
* provide customer support;
* improve the Platform;
* troubleshoot technical problems;
* comply with legal obligations;
* enforce Zama's Terms and Policies; and
* protect the rights and safety of Zama and its Users.

We will not use personal information for purposes that are materially incompatible with the purposes described in this Privacy Policy without an appropriate legal basis or notice where required.

## 10. Information Shared With Other Users

Zama is a marketplace.

Some information must be visible to other Users for the Platform to function.

Depending on the feature, other Users may see information such as:

* Seller profile information;
* profile picture;
* Listing information;
* Product photographs and videos;
* Product price;
* Product location information displayed through the Platform;
* ratings and reviews; and
* other information intentionally made public by the User.

Zama does **not** intend to publicly display a Seller's private telephone number or other private contact information merely because the Seller has created a Listing.

## 11. Third-Party Service Providers

Zama may use third-party providers to operate parts of the Platform.

These may include providers for:

* cloud hosting;
* authentication;
* databases;
* file storage;
* payment processing;
* SMS and messaging (including WhatsApp);
* push notifications;
* delivery;
* security;
* analytics;
* fraud prevention; and
* technical infrastructure.

These providers may process information on behalf of Zama as necessary to provide their services.

Examples may include Firebase and payment, SMS or delivery providers selected by Zama.

The specific providers used by Zama may change as the Platform develops.

## 12. Firebase and Cloud Services

Zama may use Firebase and related Google Cloud services for functions such as:

* authentication;
* database services;
* cloud functions;
* file storage;
* notifications;
* security; and
* other application infrastructure.

Information processed through these services is subject to the relevant technical and contractual arrangements applicable to those services.

Zama will configure these services according to the requirements of the Platform and applicable law.

## 13. Payment Providers

When a User makes or receives a payment through Zama, relevant Transaction information may be provided to the payment provider responsible for processing the payment.

The payment provider may process information according to its own privacy policy and applicable financial regulations.

Zama does not control the independent privacy practices of third-party payment providers.

## 14. Delivery Providers

If a User chooses a delivery service through Zama, relevant information may be shared with the delivery provider.

This may include information necessary to:

* identify the delivery;
* collect the Product;
* deliver the Product;
* contact the relevant parties where necessary; and
* provide tracking or delivery updates.

Zama will seek to limit information shared with delivery providers to information reasonably necessary for the delivery service.

## 15. Fraud and Security

Zama may process information to detect and prevent:

* fraudulent accounts;
* stolen accounts;
* payment fraud;
* fake Listings;
* scams;
* transaction manipulation;
* abuse of the Platform;
* unauthorized access;
* malicious activity; and
* other security threats.

Where necessary, relevant information may be used to investigate suspicious activity and protect Users and the Platform.

## 16. Legal and Regulatory Disclosure

Zama may disclose information where reasonably necessary to:

* comply with a legal obligation;
* respond to a lawful request from a competent authority;
* investigate suspected unlawful activity;
* protect Users;
* protect Zama's rights or property;
* prevent fraud or serious abuse; or
* comply with court or other legally binding processes.

Zama will seek to limit disclosures to information reasonably necessary for the relevant purpose.

## 17. User-Generated Content

Users may upload content such as:

* profile photographs;
* Product photographs;
* videos;
* Product descriptions;
* reviews;
* messages;
* and other Listing information.

Users are responsible for ensuring that they have the right to upload the content.

Users should not upload another person's private or sensitive information without appropriate authorization.

## 18. Data Security

Zama uses reasonable technical and organizational measures intended to protect personal information against unauthorized access, loss, misuse, alteration or disclosure.

Security measures may include:

* authentication controls;
* access controls;
* encryption or secure transmission where supported;
* server-side security controls;
* restricted administrative access;
* monitoring;
* security updates; and
* fraud-prevention measures.

No electronic system can be guaranteed to be completely secure.

Users are responsible for keeping their verification codes private and for securing the device they use to access Zama.

## 19. Data Retention

Zama retains information for as long as reasonably necessary for the purposes described in this Privacy Policy.

Retention periods may depend on:

* the purpose for which information was collected;
* whether the User maintains an active account;
* whether a Transaction or dispute remains active;
* fraud and security requirements;
* legal or regulatory obligations;
* accounting and transaction records;
* technical requirements; and
* legitimate business needs.

Some information may need to be retained after account deletion where required for legitimate purposes such as fraud prevention, dispute resolution, financial records, legal obligations or regulatory compliance.

Where information is no longer required, Zama will seek to delete, anonymize or securely dispose of it as appropriate.

## 20. Account Deletion

Users may request deletion of their Zama account.

Zama provides an account-deletion option within the Platform (Profile, then Delete Account) and an external method for submitting an account-deletion request.

When an account is deleted, Zama will delete or anonymize associated personal information where reasonably possible and legally permitted.

Certain information may be retained where necessary for:

* legal compliance;
* fraud prevention;
* security;
* dispute resolution;
* transaction records;
* financial records;
* enforcement of legal rights; or
* other legitimate purposes permitted by law.

Google Play currently requires apps that allow account creation to provide both an in-app account-deletion path and an external web resource through which users can request account and associated-data deletion.

Apple similarly requires apps supporting account creation to allow users to initiate account deletion within the app.

## 21. Children's Privacy

Zama is not intended to be used by children where doing so would violate applicable law or platform requirements.

Users must provide accurate information regarding their eligibility to use Zama.

If Zama becomes aware that it has collected personal information from a person who is not permitted to use the Platform, it may take appropriate steps to delete or restrict that information and account, subject to applicable law.

## 22. Cookies and Similar Technologies

If Zama's website uses cookies or similar technologies, these may be used for purposes such as:

* maintaining sessions;
* security;
* remembering preferences;
* measuring website performance; and
* improving the user experience.

The use of cookies may depend on the particular Zama website and services implemented.

## 23. Your Privacy Choices

Depending on the information and feature involved, Users may have choices concerning:

* account information;
* profile information;
* notifications;
* device permissions;
* location access;
* marketing communications, where applicable; and
* account deletion.

Users can also control certain permissions through their device settings.

## 24. Accuracy of Information

Users are responsible for ensuring that information they provide to Zama is accurate and reasonably up to date.

Users may request correction of inaccurate personal information through the available Zama account or support mechanisms.

## 25. Changes to This Privacy Policy

Zama may update this Privacy Policy when its services, technology, legal requirements or data practices change.

The updated version will show a revised **Last Updated** date.

Where required, Zama will provide additional notice of material changes.

## 26. International Processing

Zama may use third-party technology providers whose systems or infrastructure may process information outside Namibia.

Where personal information is processed outside Namibia, Zama will seek to use appropriate contractual, technical and organizational measures and comply with applicable legal requirements.

## 27. Your Responsibilities

You must not:

* provide another person's personal information without authorization;
* attempt to access another User's account;
* misuse information obtained through Zama;
* collect another User's information for unauthorized purposes;
* share private information obtained through Zama without authorization; or
* use Zama to conduct unlawful surveillance or harassment.

## 28. Relationship With Zama's Other Policies

This Privacy Policy should be read together with:

* Zama Terms & Conditions;
* Zama Seller Declaration & Listing Agreement;
* Zama Prohibited Items Policy;
* Zama Refund & Dispute Policy; and
* Zama Community Guidelines.

## 29. Privacy Contact

For privacy questions, data-access requests, correction requests or account-deletion requests, contact Zama through:

**Zama**

**Privacy Email:** ${ZAMA_PRIVACY_EMAIL}

**General Email:** ${ZAMA_LEGAL_CONTACT_EMAIL}

**Account Deletion Page:** ${ZAMA_ACCOUNT_DELETION_URL}

**Country:** Namibia

**END OF ZAMA PRIVACY POLICY**
`;


const REFUND_DISPUTE_POLICY = `
# ZAMA REFUND & DISPUTE POLICY

**Effective Date:** ${ZAMA_EFFECTIVE_DATE}
**Last Updated:** ${ZAMA_LAST_UPDATED_DATE}

## 1. Purpose and Scope

This Policy explains how Buyers and Sellers can report a problem with a transaction arranged through Zama, how Zama reviews available evidence, and how refunds or payment releases may be handled.

Zama operates as a marketplace intermediary. Unless a payment is expressly shown as received and held by Zama, Zama does not possess the Buyer's money and cannot issue a refund from funds it does not hold.

This Policy applies to ordinary marketplace transactions and food orders. It must be read with the Terms & Conditions, Seller Declaration, Privacy Policy and Community Guidelines.

## 2. Report a Problem Promptly

A Buyer or Seller should report a problem as soon as reasonably possible, preferably before the Buyer authorises release of a held payment or confirms that an order is complete.

A report should include:
* the Zama transaction or order reference;
* a clear description of what happened;
* relevant photographs or video;
* payment confirmation or proof of payment, where applicable;
* delivery, collection or meetup evidence; and
* relevant messages exchanged through Zama.

Do not send passwords, one-time codes, full bank-card details or another person's private information as evidence.

## 3. Payments and Refunds

### 3.1 EFT paid to Zama

Where the app confirms that an EFT has been received into Zama's designated account and is being held for a transaction, the funds remain held until the transaction is completed, cancelled, refunded or otherwise resolved.

Zama does not release the Seller's money without the Buyer's explicit authorisation through the approved meetup QR code or PIN process. No waiting period, expiry or passage of time automatically releases funds.

Where a refund is approved, Zama will arrange the refund using the available payment and banking process. The time required for a refund to appear may depend on the bank or payment provider.

### 3.2 Cash transactions

For a cash transaction, the Buyer pays the Seller directly. Zama does not receive or hold the cash and cannot refund it from its own transaction account.

Cash transactions must still be recorded in Zama. If a cash transaction is cancelled or disputed, the Buyer and Seller should cooperate to return or recover the money directly. Zama may review the record, assist with communication and apply account or listing measures where appropriate, but cannot guarantee recovery of cash it never held.

### 3.3 EFT paid directly to a Seller

If the app permits or records an EFT paid directly to a Seller rather than to Zama, the Seller is responsible for returning that money where a refund is agreed or required. Zama cannot independently reverse a transfer made between bank accounts.

### 3.4 Food orders

A Buyer should check a food order when it is collected or delivered and report missing, incorrect, damaged or potentially unsafe items promptly. Zama may request photographs, order details and other evidence from the Buyer and Seller.

Food refunds may depend on whether the order was prepared, collected, delivered, consumed or affected by circumstances outside either party's control. Zama will consider the evidence and applicable law; this Policy does not promise a refund in every case.

## 4. When a Refund May Be Considered

Depending on the evidence and applicable law, a refund or cancellation may be considered where:
* the Seller does not provide the agreed Product or food order;
* the item is materially different from the Listing or the agreed description;
* a material defect or safety issue was not disclosed;
* the transaction is found to involve fraud, an unauthorised listing or a prohibited item;
* the Seller and Buyer mutually agree to cancel; or
* a refund is otherwise required by applicable law.

A Buyer changing their mind after a completed transaction does not automatically create a right to a refund. Nothing in this Policy removes rights that cannot lawfully be excluded under Namibian law.

## 5. Inspection Fees

The optional Zama inspection service costs **N$50** as displayed in the app.

The fee for an inspection that has been completed is non-refundable. If the Seller removes the item or it is no longer available before the inspection takes place, the Buyer is entitled to a full refund of the N$50 inspection fee.

An inspection is a visual assessment at a particular time. It is not a guarantee, warranty, certification or pass/fail result and does not replace the Buyer's own checks.

## 6. Commission and Seller Payouts

The applicable marketplace commission is shown in the Terms & Conditions and may differ by category. Where Zama has received and holds the transaction funds, any applicable commission and authorised agent share are accounted for before the Seller payout is recorded.

For cash transactions, Zama does not deduct commission from cash it never receives. The applicable commission is recorded as an amount owed to Zama under the Seller Agreement and is handled through the process communicated in the app.

If a transaction is cancelled or refunded, Zama will review any related commission, receivable or agent allocation and make the appropriate ledger adjustment. No Seller payout is promised until the relevant funds have actually been received and the transaction is eligible for release.

## 7. Dispute Review

Zama may:
* request further information from either party;
* review listing details, transaction records, payment evidence, inspection reports and in-app messages;
* temporarily pause a held payment while a genuine dispute is investigated;
* cancel or reverse an eligible transaction;
* arrange a full or partial refund where funds are held and a refund is approved;
* release held funds only when the Buyer's explicit authorisation and the applicable transaction requirements are satisfied; or
* restrict an account or Listing where fraud, abuse or a policy breach is reasonably suspected.

Zama may be unable to resolve a dispute where the relevant payment or exchange happened entirely outside a Zama-controlled process.

## 8. Outcomes and Appeals

Possible outcomes include a transaction continuing, cancellation, a full or partial refund from held funds, a Seller payout after authorisation, or account/listing action under Zama's other Policies.

A party who disagrees with an outcome may contact Zama using the support details published in the app and provide new or additional evidence. Zama may reconsider an outcome where new evidence or an error is identified.

## 9. No Automatic Release

No payment held by Zama is released merely because a stated number of hours or days has passed. If the Buyer does not authorise release, the payment remains held until the transaction is cancelled, refunded or otherwise resolved in accordance with the Terms and applicable law.

## 10. Contact

For refund or dispute assistance, contact:

**Support Email:** ${ZAMA_LEGAL_CONTACT_EMAIL}

**Country:** Namibia

**END OF ZAMA REFUND & DISPUTE POLICY**
`;

const COMMUNITY_GUIDELINES = `
# ZAMA COMMUNITY GUIDELINES

**Effective Date:** ${ZAMA_EFFECTIVE_DATE}
**Last Updated:** ${ZAMA_LAST_UPDATED_DATE}

## 1. Our Community

Zama is a Namibian marketplace for people to buy and sell goods and discover items they are looking for. These Guidelines apply to Buyers, Sellers, food vendors, Zama Agents and anyone using the Platform.

Treat other people honestly, respectfully and fairly. Use Zama to make genuine offers and complete legitimate transactions.

## 2. Be Honest

You must:
* use accurate titles, descriptions, prices, locations and photographs;
* disclose known defects, missing parts, damage and relevant limitations;
* list only items you own or are authorised to sell;
* keep availability and stock information current;
* honour accepted offers and confirmed orders; and
* correct or remove a Listing that is inaccurate or no longer available.

Do not use stock photographs or misleading images to disguise the actual condition of an item.

## 3. Prohibited Listings and Conduct

Do not list, request, promote or trade prohibited, illegal, stolen, counterfeit, unsafe or restricted goods. The Prohibited Items Policy contains additional examples and applies alongside these Guidelines.

Do not:
* impersonate another person or business;
* create fake accounts, reviews, orders or payment evidence;
* manipulate prices, ratings, stock or transaction records;
* use Zama to launder money, commit fraud or facilitate unlawful conduct;
* spam users or publish repetitive misleading Listings;
* threaten, harass, bully, discriminate against or intimidate another person;
* publish another person's private information without permission; or
* attempt to bypass Zama's security, payment or inspection processes.

## 4. Keep Personal Contact Information Private

Do not publish personal phone numbers, email addresses, passwords, one-time codes, bank details or private contact information in Listings, Looking For requests, reviews or messages.

Use Zama's available transaction and communication features. Never ask another user to share a password or verification code.

## 5. Safe Buying and Selling

Buyers should:
* read the Listing carefully and ask questions before agreeing to buy;
* inspect an item before authorising a held payment to be released;
* verify payment instructions shown inside the app;
* keep proof of payment and collection or delivery; and
* report suspected fraud or a serious problem promptly.

Sellers should:
* confirm that the payment method and transaction status shown in Zama are genuine;
* never rely on a screenshot alone as proof that an EFT has cleared;
* hand over the item only in accordance with the agreed transaction process; and
* never ask a Buyer to share their meetup PIN or QR code before they have inspected the item and are ready to authorise release.

For cash transactions, record the transaction in Zama and follow the cash process shown in the app. Zama does not hold cash paid directly to a Seller.

## 6. Food Vendors

Food vendors must describe their products accurately, keep stock and availability current, handle food responsibly, and comply with applicable food-safety requirements. Do not offer food that is unsafe, contaminated, unlawfully prepared or otherwise prohibited.

Buyers should check their order on collection or delivery and report an issue promptly.

## 7. Zama Agents

Zama Agents must:
* act honestly, independently and respectfully;
* inspect only items assigned through the authorised Zama process;
* record accurate observations and upload genuine evidence;
* never alter, stage or fabricate inspection photographs or reports;
* never promise a pass, guarantee, warranty or outcome that the inspection does not provide;
* never request an unauthorised payment, gift or personal benefit; and
* protect the privacy and property of Buyers and Sellers.

An inspection is a visual assessment, not a pass/fail decision or a guarantee of quality or future performance.

## 8. Reviews and Feedback

Reviews must reflect genuine experiences. Do not submit fake reviews, offer rewards for dishonest ratings, threaten users over a review or manipulate the review process.

You may report content that you reasonably believe is false, abusive, unlawful or otherwise violates Zama's Policies.

## 9. Reporting and Enforcement

Use the report or support features in Zama to raise concerns. Provide enough detail for Zama to identify the Listing, account, request or transaction.

Depending on the circumstances, Zama may remove content, restrict a Listing, issue a warning, pause a transaction, limit account features, suspend an Agent or account, or permanently disable access. Serious suspected unlawful conduct may be referred to the appropriate authorities where required or permitted by law.

Zama considers the nature, seriousness, evidence and history of the conduct when deciding what action is appropriate. Users may contact Zama through the published support details to request a review of an account or content decision.

## 10. Updates

Zama may update these Guidelines as the Platform develops. The current version will be made available in the app.

**Support Email:** ${ZAMA_LEGAL_CONTACT_EMAIL}

**Country:** Namibia

**END OF ZAMA COMMUNITY GUIDELINES**
`;

export const LEGAL_DOCS: Record<LegalDocId, LegalDoc> = {
  "seller-declaration": {
    id: "seller-declaration",
    title: "Seller Declaration & Listing Agreement",
    content: SELLER_DECLARATION.trim(),
  },
  "prohibited-items": {
    id: "prohibited-items",
    title: "Prohibited Items Policy",
    content: PROHIBITED_ITEMS.trim(),
  },
  terms: {
    id: "terms",
    title: "Terms & Conditions",
    content: TERMS.trim(),
  },
  privacy: {
    id: "privacy",
    title: "Privacy Policy",
    content: PRIVACY.trim(),
  },
  "refund-dispute": {
    id: "refund-dispute",
    title: "Refund & Dispute Policy",
    content: REFUND_DISPUTE_POLICY.trim(),
  },
  "community-guidelines": {
    id: "community-guidelines",
    title: "Community Guidelines",
    content: COMMUNITY_GUIDELINES.trim(),
  },
};